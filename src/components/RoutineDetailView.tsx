'use client';

import React, { useState, useEffect, useRef } from 'react';
import { logExerciseProgress } from '@/services/workoutActions';
import GymZoneMap, { getMachineZone } from './GymZoneMap';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyType = any;

interface RoutineDetailViewProps {
    sessionId: string;
    userId: string;
    routine: AnyType; // Using any for simplicity as it matches the dynamic schema
    onNext: () => void;
    onBack: () => void;
    isLastRoutine: boolean;
    initialLogs: AnyType[];
    allExercises?: AnyType[];
}

export default function RoutineDetailView({
    sessionId,
    userId,
    routine,
    onNext,
    onBack,
    isLastRoutine,
    initialLogs,
    allExercises = []
}: RoutineDetailViewProps) {
    const [logs, setLogs] = useState<Record<string, number | string>>(() => {
        const initialMap: Record<string, number | string> = {};
        initialLogs.forEach(log => {
            const idx = typeof log.seriesIndex === 'number' ? log.seriesIndex : 0;
            initialMap[`${log.exerciseId}-${idx}`] = log.weight;
        });
        return initialMap;
    });

    const [timerSeconds, setTimerSeconds] = useState<number | null>(null);
    const [timerActive, setTimerActive] = useState(false);
    const [activeVideoUrl, setActiveVideoUrl] = useState<string | null>(null);
    const [selectedMachines, setSelectedMachines] = useState<Record<string, AnyType>>({});
    const [switchingMachineItemId, setSwitchingMachineItemId] = useState<string | null>(null);
    const [showZoneIntro, setShowZoneIntro] = useState(true);
    const timerRef = useRef<NodeJS.Timeout | null>(null);
    const [isMobile, setIsMobile] = useState(false);

    useEffect(() => {
        const checkMobile = () => setIsMobile(window.innerWidth < 768);
        checkMobile();
        window.addEventListener('resize', checkMobile);
        return () => window.removeEventListener('resize', checkMobile);
    }, []);

    useEffect(() => {
        const initialMap: Record<string, number | string> = {};
        initialLogs.forEach(log => {
            const idx = typeof log.seriesIndex === 'number' ? log.seriesIndex : 0;
            initialMap[`${log.exerciseId}-${idx}`] = log.weight;
        });
        setLogs(initialMap);
    }, [sessionId, initialLogs]);

    useEffect(() => {
        setTimerActive(false);
        setTimerSeconds(null);
        setSelectedMachines({});
        setSwitchingMachineItemId(null);
        setShowZoneIntro(true);
        if (timerRef.current) clearInterval(timerRef.current);
    }, [routine.id]);

    useEffect(() => {
        if (timerActive && timerSeconds !== null && timerSeconds > 0) {
            timerRef.current = setInterval(() => {
                setTimerSeconds(prev => (prev !== null && prev > 0 ? prev - 1 : 0));
            }, 1000);
        } else if (timerSeconds === 0) {
            setTimerActive(false);
            if (timerRef.current) clearInterval(timerRef.current);
            // Optional: Play a sound or visual cue
        }

        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
        };
    }, [timerActive, timerSeconds]);

    const handleWeightChange = async (exerciseId: string, seriesIndex: number, weight: string) => {
        const key = `${exerciseId}-${seriesIndex}`;
        setLogs(prev => ({ ...prev, [key]: weight }));

        if (weight.trim() === '' || weight.endsWith('.') || weight.endsWith(',')) {
            return;
        }

        const normalized = weight.replace(',', '.');
        const weightNum = parseFloat(normalized);
        if (isNaN(weightNum) || weightNum < 0) return;

        await logExerciseProgress(userId, sessionId, exerciseId, seriesIndex, weightNum);
    };

    const startTimer = (seconds: number) => {
        setTimerSeconds(seconds);
        setTimerActive(true);
    };

    const getYouTubeId = (url: string) => {
        if (!url) return null;
        const clean = url.trim();
        if (clean.includes('youtube.com/embed/')) return clean.split('embed/')[1]?.split('?')[0]?.split('&')[0]?.split('#')[0];
        if (clean.includes('youtube.com/watch?v=')) return clean.split('v=')[1]?.split('&')[0]?.split('?')[0]?.split('#')[0];
        if (clean.includes('youtu.be/')) return clean.split('youtu.be/')[1]?.split('?')[0]?.split('&')[0]?.split('#')[0];
        if (clean.includes('youtube.com/shorts/')) return clean.split('shorts/')[1]?.split('?')[0]?.split('&')[0]?.split('#')[0];
        if (clean.includes('youtube.com/v/')) return clean.split('v/')[1]?.split('?')[0]?.split('&')[0]?.split('#')[0];
        return null;
    };

    const getEmbedUrl = (url: string) => {
        if (!url) return null;
        const clean = url.trim();
        const videoId = getYouTubeId(clean);
        if (videoId) return `https://www.youtube.com/embed/${videoId}`;
        if (clean.includes('youtube.com/embed/')) return clean.startsWith('http') ? clean : `https://${clean}`;
        return clean.startsWith('http') ? clean : `https://${clean}`;
    };

    const getThumbnailUrl = (url: string) => {
        const videoId = getYouTubeId(url);
        if (videoId) {
            return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
        }
        return null;
    };

    const isExternalUrl = (url: string | null) => {
        if (!url) return false;
        const clean = url.trim().toLowerCase();
        return clean.includes('youtube.com') || clean.includes('youtu.be');
    };

    const resolveItemMachine = (item: AnyType) => {
        const matchingExercises = (allExercises || []).filter(
            (ex: AnyType) => ex.number != null && item.exercise?.number != null && ex.number === item.exercise.number
        );
        const machinesFromNumberGroup = matchingExercises.flatMap((ex: AnyType) => ex.machines || []);

        const rawMachines = [
            ...(item.exercise?.machines || []),
            ...(item.machine ? [item.machine] : []),
            ...machinesFromNumberGroup
        ];

        const allMachinesForItem = Array.from(
            new Map(rawMachines.filter((m: AnyType) => m && m.id).map((m: AnyType) => [m.id, m])).values()
        );

        const currentMachine = selectedMachines[item.id] || item.machine || allMachinesForItem[0] || item.exercise?.machines?.[0];
        return { matchingExercises, allMachinesForItem, currentMachine };
    };

    if (showZoneIntro) {
        return (
            <div style={containerStyle}>
                <div style={headerStyle(isMobile, false)}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '15px', width: '100%' }}>
                        <button onClick={onBack} style={{ ...backButtonStyle, padding: '6px 10px', marginBottom: 0 }}>←</button>
                        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                            <span style={{ fontSize: '0.75rem', color: '#ff8a8a', fontWeight: 'bold', letterSpacing: '0.5px' }}>
                                📍 UBICACIÓN DE LA RUTINA
                            </span>
                            <h2 style={{ ...titleStyle(isMobile), margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {routine.name}
                            </h2>
                        </div>
                    </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', marginTop: '1.2rem', marginBottom: '6rem' }}>
                    {(routine.exercises || []).map((item: AnyType) => {
                        const { currentMachine } = resolveItemMachine(item);
                        const machineNumber = currentMachine?.number ?? null;
                        const zone = getMachineZone(machineNumber);

                        return (
                            <div key={item.id} style={{ ...exerciseCardStyle, marginBottom: 0 }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                                        <div style={{ ...prominentMachineHeaderStyle, fontSize: isMobile ? '1.1rem' : '1.4rem', padding: isMobile ? '8px 16px' : '10px 20px' }}>
                                            {machineNumber ? `MÁQUINA Nº ${machineNumber}` : 'MÁQUINA GENÉRICA'}
                                        </div>
                                        {zone && (
                                            <div style={{
                                                backgroundColor: 'rgba(255, 77, 77, 0.18)',
                                                border: '1px solid #ff4d4d',
                                                color: '#fff',
                                                padding: '8px 16px',
                                                borderRadius: '12px',
                                                fontWeight: 900,
                                                fontSize: isMobile ? '0.95rem' : '1.15rem'
                                            }}>
                                                📍 {zone.name.toUpperCase()} ({zone.positionLabel})
                                            </div>
                                        )}
                                    </div>
                                    <div style={{ fontSize: isMobile ? '1.05rem' : '1.25rem', fontWeight: 'bold', color: '#ddd', marginTop: '4px' }}>
                                        Nº {item.exercise?.number} — {item.exercise?.name}
                                    </div>
                                </div>

                                <GymZoneMap
                                    machineNumber={machineNumber}
                                    machineDescription={currentMachine?.description}
                                    compact={isMobile}
                                />
                            </div>
                        );
                    })}
                </div>

                <div style={footerStyle}>
                    <button onClick={() => {
                        setShowZoneIntro(false);
                        window.scrollTo(0, 0);
                    }} style={nextButtonStyle(isMobile)}>
                        Ir a la Rutina →
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div style={containerStyle}>
            <div style={headerStyle(isMobile, timerActive)}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', width: '100%' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, overflow: 'hidden' }}>
                        <button onClick={onBack} style={{ ...backButtonStyle, padding: '6px 10px', marginBottom: 0 }}>←</button>
                        <h2 style={{ ...titleStyle(isMobile), margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {routine.name}
                        </h2>
                    </div>
                    <button
                        onClick={() => setShowZoneIntro(true)}
                        style={{
                            backgroundColor: 'rgba(255, 77, 77, 0.15)',
                            color: '#ff4d4d',
                            border: '1px solid #ff4d4d',
                            borderRadius: '10px',
                            padding: isMobile ? '6px 10px' : '8px 14px',
                            fontSize: isMobile ? '0.8rem' : '0.9rem',
                            fontWeight: 'bold',
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                            flexShrink: 0
                        }}
                    >
                        📍 Ver plano
                    </button>
                </div>
            </div>

            <div style={exerciseListStyle}>
                {routine.exercises.map((item: AnyType) => {
                    const { matchingExercises, allMachinesForItem, currentMachine } = resolveItemMachine(item);
                    const matchingExerciseForCurrentMachine = matchingExercises.find((ex: AnyType) =>
                        ex.machines?.some((m: AnyType) => m.id === currentMachine?.id)
                    );
                    const effectiveExercise = matchingExerciseForCurrentMachine || item.exercise;

                    const hasAlternatives = allMachinesForItem.length > 1;
                    const isSwitching = switchingMachineItemId === item.id;

                    const videoUrl = currentMachine?.videoUrl || effectiveExercise?.videoUrl || effectiveExercise?.videoFile;
                    const isExternal = isExternalUrl(videoUrl);

                    return (
                        <div key={item.id} style={exerciseCardStyle}>
                            <div style={exerciseHeaderStyle}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                                        <div style={{ ...prominentMachineHeaderStyle, fontSize: isMobile ? '1.1rem' : '1.5rem', padding: isMobile ? '8px 16px' : '12px 24px' }}>
                                            {currentMachine?.number
                                                ? `MÁQUINA Nº ${currentMachine.number}`
                                                : 'MÁQUINA GENÉRICA'}
                                        </div>

                                        {hasAlternatives && (
                                            <button
                                                onClick={() => setSwitchingMachineItemId(isSwitching ? null : item.id)}
                                                style={{
                                                    backgroundColor: isSwitching ? '#ff4d4d' : 'rgba(255, 77, 77, 0.15)',
                                                    color: isSwitching ? '#fff' : '#ff4d4d',
                                                    border: '1px solid #ff4d4d',
                                                    borderRadius: '20px',
                                                    padding: isMobile ? '6px 12px' : '8px 16px',
                                                    fontSize: isMobile ? '0.8rem' : '0.9rem',
                                                    fontWeight: 'bold',
                                                    cursor: 'pointer',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '6px',
                                                    transition: 'all 0.2s ease',
                                                    boxShadow: '0 2px 8px rgba(255, 77, 77, 0.2)'
                                                }}
                                            >
                                                <span>⚠️</span>
                                                <span>{isSwitching ? 'Cerrar' : 'Ocupado'}</span>
                                            </button>
                                        )}
                                    </div>

                                    {/* Machine switcher panel */}
                                    {isSwitching && hasAlternatives && (
                                        <div style={{
                                            marginTop: '10px',
                                            padding: '12px 16px',
                                            backgroundColor: '#161616',
                                            borderRadius: '12px',
                                            border: '1px solid #ff4d4d',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: '10px'
                                        }}>
                                            <div style={{ fontSize: '0.85rem', color: '#ff8a8a', fontWeight: 'bold' }}>
                                                ⚠️ Máquina {currentMachine?.number} ocupada. Elige una máquina alternativa disponible para este ejercicio:
                                            </div>
                                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                                {allMachinesForItem
                                                    .sort((a: AnyType, b: AnyType) => a.number - b.number)
                                                    .map((m: AnyType) => {
                                                        const isSelected = m.id === currentMachine?.id;
                                                        const mZone = getMachineZone(m.number);
                                                        return (
                                                            <button
                                                                key={m.id}
                                                                onClick={() => {
                                                                    setSelectedMachines(prev => ({ ...prev, [item.id]: m }));
                                                                    setSwitchingMachineItemId(null);
                                                                }}
                                                                style={{
                                                                    padding: '8px 14px',
                                                                    backgroundColor: isSelected ? '#ff4d4d' : '#222',
                                                                    color: isSelected ? '#fff' : '#ccc',
                                                                    border: isSelected ? '1px solid #ff4d4d' : '1px solid #444',
                                                                    borderRadius: '8px',
                                                                    cursor: 'pointer',
                                                                    fontSize: '0.85rem',
                                                                    fontWeight: isSelected ? 'bold' : 'normal',
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    gap: '6px',
                                                                    transition: 'all 0.15s ease'
                                                                }}
                                                            >
                                                                <span>⚙️</span>
                                                                <span>
                                                                    {isSelected ? '✓ ' : ''}Máquina {m.number} ({m.description || 'Sin desc.'})
                                                                    {mZone ? ` · ${mZone.name}` : ''}
                                                                </span>
                                                            </button>
                                                        );
                                                    })}
                                            </div>
                                        </div>
                                    )}

                                    {!isSwitching && hasAlternatives && (
                                        <div style={{ fontSize: isMobile ? '0.8rem' : '0.9rem', color: '#999', marginTop: '4px' }}>
                                            🔄 Alternativas: {allMachinesForItem.filter((m: AnyType) => m.id !== currentMachine?.id).map((m: AnyType) => {
                                                const z = getMachineZone(m.number);
                                                return `Máq. ${m.number} (${m.description}${z ? ` · ${z.name}` : ''})`;
                                            }).join(' · ')}
                                        </div>
                                    )}

                                    {currentMachine?.number && (
                                        <div style={{ marginTop: '8px' }}>
                                            <GymZoneMap
                                                machineNumber={currentMachine.number}
                                                machineDescription={currentMachine.description}
                                                compact={isMobile}
                                            />
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div style={horizontalSeriesContainerStyle}>
                                {Array.from({ length: item.series }).map((_, idx) => (
                                    <div
                                        key={idx}
                                        style={{
                                            ...seriesCardStyle,
                                            minWidth: isMobile ? '94px' : '125px',
                                            padding: isMobile ? '0.9rem 0.5rem' : '1.25rem 0.9rem'
                                        }}
                                    >
                                        <span style={seriesIdxStyle}>SERIE {idx + 1}</span>
                                        <span style={{ ...repsStyle, fontSize: isMobile ? '1.7rem' : '2.3rem', lineHeight: 1.1 }}>
                                            {Array.isArray(item.reps) ? item.reps[idx] || item.reps[0] : item.reps}
                                        </span>
                                        <span style={{ fontSize: isMobile ? '0.68rem' : '0.8rem', color: '#666', marginBottom: '6px' }}>REPS</span>
                                        <div style={seriesWeightWrapperStyle}>
                                            <input
                                                type="number"
                                                inputMode="decimal"
                                                step="any"
                                                min="0"
                                                placeholder="Peso"
                                                aria-label={`Peso serie ${idx + 1} en kg`}
                                                value={logs[`${item.exerciseId}-${idx}`] ?? ''}
                                                onChange={(e) => handleWeightChange(item.exerciseId, idx, e.target.value)}
                                                style={{
                                                    ...seriesWeightInputStyle,
                                                    fontSize: isMobile ? '1.05rem' : '1.25rem',
                                                    padding: isMobile ? '6px 4px' : '8px 6px'
                                                }}
                                            />
                                            <span style={{ fontSize: '0.72rem', color: '#888', fontWeight: 'bold' }}>kg</span>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div style={exerciseContentContainerStyle}>
                                {/* Information and Video Column */}
                                <div style={infoColStyle}>
                                    <h3 style={{ ...exerciseNameStyle, fontSize: isMobile ? '1.3rem' : '1.8rem' }}>
                                        Nº {effectiveExercise?.number || item.exercise?.number} — {effectiveExercise?.name || item.exercise?.name}
                                    </h3>
                                    {videoUrl ? (
                                        <div
                                            onClick={() => setActiveVideoUrl(videoUrl)}
                                            style={{
                                                ...largeVideoPreviewStyle,
                                                backgroundImage: getThumbnailUrl(videoUrl) ? `url(${getThumbnailUrl(videoUrl)})` : 'none',
                                                backgroundSize: 'cover',
                                                backgroundPosition: 'center',
                                                position: 'relative',
                                                overflow: 'hidden'
                                            }}
                                        >
                                            {!isExternal && (
                                                <video
                                                    src={`${videoUrl}#t=0.1`}
                                                    style={{ width: '100%', height: '100%', objectFit: 'cover', position: 'absolute', top: 0, left: 0 }}
                                                    preload="metadata"
                                                    muted
                                                    playsInline
                                                />
                                            )}
                                            <div style={{
                                                ...playOverlayStyle,
                                                backgroundColor: (getThumbnailUrl(videoUrl) || !isExternal) ? 'rgba(0,0,0,0.4)' : 'transparent',
                                                zIndex: 1
                                            }}>
                                                <span style={{ fontSize: isMobile ? '2rem' : '3rem' }}>▶</span>
                                                <span style={{ fontWeight: 'bold', fontSize: isMobile ? '0.8rem' : '1rem' }}>VER VÍDEO</span>
                                            </div>
                                            {!getThumbnailUrl(videoUrl) && isExternal && (
                                                <div style={placeholderImageStyle}>
                                                    <span style={{ fontSize: isMobile ? '3rem' : '4rem', opacity: 0.3 }}>🏋️‍♂️</span>
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <div style={placeholderImageStyle}>
                                            <span style={{ fontSize: isMobile ? '3.5rem' : '5rem', opacity: 0.2 }}>🏋️‍♀️</span>
                                            <span style={{ color: '#444', fontSize: isMobile ? '0.8rem' : '1rem' }}>Sin vídeo</span>
                                        </div>
                                    )}
                                </div>

                                {/* Interaction Column: Timer */}
                                <div style={interactionColStyle}>
                                    {timerSeconds !== null && (
                                        <div style={inlineTimerBoxStyle}>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', marginBottom: '4px' }}>
                                                <span style={{ fontSize: isMobile ? '1.8rem' : '2.5rem', fontWeight: 'bold', color: '#ff4d4d' }}>
                                                    {Math.floor(timerSeconds / 60)}:{(timerSeconds % 60).toString().padStart(2, '0')}
                                                </span>
                                                <button
                                                    onClick={() => {
                                                        setTimerActive(false);
                                                        setTimerSeconds(null);
                                                    }}
                                                    style={stopTimerButtonStyle}
                                                >
                                                    PARAR
                                                </button>
                                            </div>
                                            <span style={{ fontSize: '0.7rem', color: '#666' }}>RECUPERACIÓN EN CURSO</span>
                                        </div>
                                    )}
                                    <button
                                        onClick={() => startTimer(parseInt(item.restingTime) || 60)}
                                        style={{ ...bigRestButtonStyle, marginTop: 0, fontSize: isMobile ? '1.2rem' : '1.5rem', padding: isMobile ? '15px' : '20px' }}
                                    >
                                        Iniciar descanso ({item.restingTime}s)
                                    </button>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            <div style={footerStyle}>
                <button onClick={onNext} style={nextButtonStyle(isMobile)}>
                    {isLastRoutine ? 'Finalizar Sesión' : 'Siguiente Rutina →'}
                </button>
            </div>

            {/* Video Modal Integration */}
            {activeVideoUrl && (
                <div style={modalOverlayStyle} onClick={() => setActiveVideoUrl(null)}>
                    <div style={modalContentStyle} onClick={e => e.stopPropagation()}>
                        <button style={closeButtonStyle} onClick={() => setActiveVideoUrl(null)}>✕</button>
                        {isExternalUrl(activeVideoUrl) ? (
                            <div style={{ position: 'relative', paddingBottom: '56.25%', height: 0, overflow: 'hidden', borderRadius: '12px' }}>
                                <iframe
                                    src={getEmbedUrl(activeVideoUrl) || ''}
                                    style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', border: 0 }}
                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                    referrerPolicy="strict-origin-when-cross-origin"
                                    allowFullScreen
                                />
                            </div>
                        ) : (
                            <video src={activeVideoUrl} controls autoPlay playsInline style={videoPlayerStyle} />
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

const containerStyle: React.CSSProperties = {
    maxWidth: '800px',
    margin: '0 auto',
    padding: '1rem',
    color: '#fff',
};

const headerStyle: (isMobile: boolean, isActive: boolean) => React.CSSProperties = (isMobile, isActive) => ({
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: isMobile ? '1rem' : '2rem',
    borderBottom: '1px solid #222',
    position: 'sticky',
    top: 0,
    backgroundColor: 'rgba(5, 5, 5, 0.95)',
    zIndex: 100,
    backdropFilter: 'blur(10px)',
    boxShadow: isActive ? '0 4px 20px rgba(255, 77, 77, 0.2)' : 'none',
});

const titleStyle: (isMobile: boolean) => React.CSSProperties = (isMobile) => ({
    fontSize: isMobile ? '1.3rem' : '1.8rem',
    margin: 0,
    color: '#ff4d4d',
    fontWeight: 'bold',
});

const backButtonStyle: React.CSSProperties = {
    background: 'none',
    border: '1px solid #333',
    color: '#888',
    padding: '8px 12px',
    borderRadius: '10px',
    cursor: 'pointer',
    fontSize: '1.2rem',
};

const exerciseListStyle: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    gap: '2rem',
    marginBottom: '5rem',
};

const exerciseCardStyle: React.CSSProperties = {
    backgroundColor: '#111',
    borderRadius: '24px',
    padding: '1.2rem',
    marginBottom: '2rem',
    border: '1px solid #222',
    boxSizing: 'border-box',
    width: '100%',
    overflow: 'hidden',
};

const exerciseHeaderStyle: React.CSSProperties = {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '1.5rem',
    flexWrap: 'wrap',
    gap: '10px',
};

const prominentMachineHeaderStyle: React.CSSProperties = {
    backgroundColor: '#ff4d4d',
    color: '#fff',
    padding: '12px 24px',
    borderRadius: '12px',
    fontSize: '1.5rem',
    fontWeight: '900',
    boxShadow: '0 6px 15px rgba(255, 77, 77, 0.5)',
    whiteSpace: 'nowrap',
};

const exerciseNameStyle: React.CSSProperties = {
    fontSize: '1.8rem',
    margin: 0,
    fontWeight: 'bold',
};

const horizontalSeriesContainerStyle: React.CSSProperties = {
    display: 'flex',
    gap: '15px',
    overflowX: 'auto',
    padding: '10px 5px 25px 5px',
    marginBottom: '20px',
    borderBottom: '1px solid #222',
};

const seriesCardStyle: React.CSSProperties = {
    flex: '1',
    minWidth: '100px',
    backgroundColor: '#0a0a0a',
    borderRadius: '16px',
    padding: '1.5rem 1rem',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '5px',
    border: '1px solid #1a1a1a',
    boxShadow: '0 4px 15px rgba(0,0,0,0.3)',
};

const exerciseContentContainerStyle: React.CSSProperties = {
    display: 'flex',
    gap: '2rem',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    width: '100%',
    boxSizing: 'border-box',
};

const infoColStyle: React.CSSProperties = {
    flex: '1.5',
    minWidth: '280px',
    maxWidth: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: '1rem',
    boxSizing: 'border-box',
};

const interactionColStyle: React.CSSProperties = {
    flex: '1',
    minWidth: '280px',
    maxWidth: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: '1.5rem',
    boxSizing: 'border-box',
};

const inlineTimerBoxStyle: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 77, 77, 0.05)',
    padding: '1rem 1.5rem',
    borderRadius: '16px',
    border: '1px solid rgba(255, 77, 77, 0.2)',
    marginBottom: '10px',
    width: '100%',
    boxSizing: 'border-box',
};

const stopTimerButtonStyle: React.CSSProperties = {
    backgroundColor: '#222',
    color: '#ff4d4d',
    border: '1px solid #333',
    padding: '8px 12px',
    borderRadius: '8px',
    fontSize: '0.8rem',
    fontWeight: 'bold',
    cursor: 'pointer',
};

const seriesWeightWrapperStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '4px',
    width: '100%',
    marginTop: '4px',
};

const seriesWeightInputStyle: React.CSSProperties = {
    backgroundColor: '#000',
    border: '1.5px solid #ff4d4d',
    color: '#fff',
    borderRadius: '10px',
    width: '100%',
    maxWidth: '82px',
    fontWeight: '800',
    textAlign: 'center',
    outline: 'none',
    boxSizing: 'border-box',
};

const largeVideoPreviewStyle: React.CSSProperties = {
    width: '100%',
    maxWidth: '100%',
    boxSizing: 'border-box',
    aspectRatio: '16/9',
    backgroundColor: '#050505',
    borderRadius: '16px',
    border: '2px solid #222',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    position: 'relative',
    overflow: 'hidden',
    transition: 'all 0.3s',
};

const playOverlayStyle: React.CSSProperties = {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 77, 77, 0.15)',
    zIndex: 2,
    color: '#ff4d4d',
    transition: 'all 0.3s',
};

const placeholderImageStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0a0a0a',
    borderRadius: '16px',
    border: '2px solid #1a1a1a',
};



const seriesIdxStyle: React.CSSProperties = {
    fontSize: '1rem',
    color: '#ff4d4d',
    fontWeight: 'bold',
    opacity: 0.8,
};

const repsStyle: React.CSSProperties = {
    fontSize: '2.5rem',
    fontWeight: '900',
    color: '#fff',
};


const bigRestButtonStyle: React.CSSProperties = {
    backgroundColor: '#333',
    border: '1px solid #444',
    color: '#fff',
    padding: '20px',
    borderRadius: '16px',
    cursor: 'pointer',
    fontSize: '1.5rem',
    fontWeight: 'bold',
    transition: 'all 0.2s',
    marginTop: '20px',
    width: '100%',
};

const footerStyle: React.CSSProperties = {
    position: 'fixed',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
    padding: '1rem',
    borderTop: '1px solid #222',
    display: 'flex',
    justifyContent: 'center',
    zIndex: 10,
    backdropFilter: 'blur(5px)',
};

const nextButtonStyle: (isMobile: boolean) => React.CSSProperties = (isMobile) => ({
    backgroundColor: '#ff4d4d',
    color: '#fff',
    border: 'none',
    padding: isMobile ? '1rem 2rem' : '1.5rem 5rem',
    borderRadius: '16px',
    fontSize: isMobile ? '1.2rem' : '1.8rem',
    fontWeight: 'bold',
    cursor: 'pointer',
    boxShadow: '0 8px 25px rgba(255, 77, 77, 0.4)',
    width: isMobile ? '90%' : 'auto',
});


const modalOverlayStyle: React.CSSProperties = {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.9)',
    zIndex: 1000,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    padding: '1rem',
};

const modalContentStyle: React.CSSProperties = {
    position: 'relative',
    maxWidth: '900px',
    width: '100%',
};

const closeButtonStyle: React.CSSProperties = {
    position: 'absolute',
    top: '-40px',
    right: 0,
    background: 'none',
    border: 'none',
    color: '#fff',
    fontSize: '2rem',
    cursor: 'pointer',
};

const videoPlayerStyle: React.CSSProperties = {
    width: '100%',
    borderRadius: '12px',
};
