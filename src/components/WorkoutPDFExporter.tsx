'use client';

import React, { useState } from 'react';
import jsPDF from 'jspdf';
import { getTrainingPlan } from '@/services/workoutActions';
import { getMachineZone } from './GymZoneMap';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyType = any;

interface WorkoutPDFExporterProps {
    plan: AnyType;
    userId?: string;
    onComplete?: () => void;
    prominent?: boolean;
    label?: string;
}

function sanitizePdfText(value: unknown): string {
    if (value == null) return '';
    return String(value)
        .replace(/[\u2013\u2014]/g, '-')
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/\u2026/g, '...')
        .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '')
        .trim();
}

export default function WorkoutPDFExporter({ plan, userId, onComplete, prominent = false, label }: WorkoutPDFExporterProps) {
    const [exporting, setExporting] = useState(false);

    const exportPDF = async () => {
        if (exporting) return;
        setExporting(true);

        try {
            // Cargar el plan completo desde el servidor (incluyendo pesos por serie si hay userId)
            const fullPlan = await getTrainingPlan(plan.id, userId);
            if (!fullPlan) {
                alert('No se pudo cargar el contenido completo del plan para generar el PDF.');
                return;
            }

            const pdf = new jsPDF({
                orientation: 'portrait',
                unit: 'mm',
                format: 'a4'
            });

            const pageWidth = pdf.internal.pageSize.getWidth();
            const pageHeight = pdf.internal.pageSize.getHeight();
            const margin = 14;
            const topMargin = 15;
            const bottomMargin = 18;
            const contentWidth = pageWidth - margin * 2;
            const maxY = pageHeight - bottomMargin;

            let y = topMargin;

            const ensureSpace = (neededHeight: number) => {
                if (y + neededHeight > maxY) {
                    pdf.addPage();
                    y = topMargin;
                    return true;
                }
                return false;
            };

            // 1. Cabecera del Plan
            pdf.setFont('helvetica', 'bold');
            pdf.setFontSize(13);
            pdf.setTextColor(255, 77, 77);
            pdf.text('TITAN CLUB', pageWidth - margin, y + 5, { align: 'right' });

            pdf.setFont('helvetica', 'bold');
            pdf.setFontSize(19);
            pdf.setTextColor(20, 20, 20);
            const planTitle = sanitizePdfText(fullPlan.name) || 'Plan de Entrenamiento';
            const titleLines = pdf.splitTextToSize(planTitle, contentWidth - 38);
            pdf.text(titleLines, margin, y + 5);
            y += titleLines.length * 7 + 2;

            const planDesc = sanitizePdfText(fullPlan.description) || 'Plan de entrenamiento personalizado';
            pdf.setFont('helvetica', 'italic');
            pdf.setFontSize(10);
            pdf.setTextColor(100, 100, 100);
            const descLines = pdf.splitTextToSize(planDesc, contentWidth);
            pdf.text(descLines, margin, y);
            y += descLines.length * 4.5 + 3;

            pdf.setDrawColor(255, 77, 77);
            pdf.setLineWidth(0.8);
            pdf.line(margin, y, pageWidth - margin, y);
            y += 7;

            const showWeights = Boolean(userId);

            // Column layout for exercise tables (total width = 182mm)
            const colExX = margin + 2;
            const colExW = showWeights ? 56 : 72;
            const colMaqX = showWeights ? margin + 60 : margin + 76;
            const colMaqW = showWeights ? 32 : 38;
            const colSeriesX = showWeights ? margin + 98 : margin + 123;
            const colRepsX = showWeights ? margin + 117 : margin + 146;
            const colRepsW = 24;
            const colWeightsX = margin + 145;
            const colWeightsW = 28;
            const colRestX = margin + 172;

            const drawTableHeader = () => {
                pdf.setFillColor(243, 244, 246);
                pdf.rect(margin, y, contentWidth, 7, 'F');
                pdf.setDrawColor(220, 220, 220);
                pdf.setLineWidth(0.25);
                pdf.line(margin, y + 7, pageWidth - margin, y + 7);

                pdf.setFont('helvetica', 'bold');
                pdf.setFontSize(7.5);
                pdf.setTextColor(75, 85, 99);
                pdf.text('EJERCICIO', colExX, y + 4.7);
                pdf.text('MÁQUINA / ZONA', colMaqX, y + 4.7);
                pdf.text('SERIES', colSeriesX, y + 4.7, { align: 'center' });
                pdf.text('REPETICIONES', colRepsX, y + 4.7, { align: 'center' });
                if (showWeights) {
                    pdf.text('PESOS (kg)', colWeightsX, y + 4.7, { align: 'center' });
                }
                pdf.text('DESCANSO', colRestX, y + 4.7, { align: 'center' });
                y += 7;
            };

            const weeks = fullPlan.weeks || [];
            if (weeks.length === 0) {
                pdf.setFont('helvetica', 'italic');
                pdf.setFontSize(10);
                pdf.setTextColor(120, 120, 120);
                pdf.text('Este plan todavía no tiene semanas configuradas.', margin, y + 5);
            }

            // 2. Recorrer Semanas, Sesiones, Rutinas y Ejercicios
            for (let wIdx = 0; wIdx < weeks.length; wIdx++) {
                const week = weeks[wIdx];
                const sessions = week.sessions || [];

                ensureSpace(24);

                // Cabecera de Semana
                pdf.setFillColor(20, 20, 20);
                pdf.roundedRect(margin, y, contentWidth, 9.5, 1.5, 1.5, 'F');
                pdf.setFont('helvetica', 'bold');
                pdf.setFontSize(12);
                pdf.setTextColor(255, 255, 255);
                pdf.text(`SEMANA ${week.number}`, margin + 4, y + 6.4);

                pdf.setFont('helvetica', 'normal');
                pdf.setFontSize(8.5);
                pdf.setTextColor(210, 210, 210);
                const sessionCountLabel = `${sessions.length} ${sessions.length === 1 ? 'sesión' : 'sesiones'}`;
                pdf.text(sessionCountLabel, pageWidth - margin - 4, y + 6.3, { align: 'right' });
                y += 13;

                if (sessions.length === 0) {
                    pdf.setFont('helvetica', 'italic');
                    pdf.setFontSize(9.5);
                    pdf.setTextColor(130, 130, 130);
                    pdf.text('Sin sesiones configuradas en esta semana.', margin + 2, y + 3);
                    y += 10;
                    continue;
                }

                for (let sIdx = 0; sIdx < sessions.length; sIdx++) {
                    const session = sessions[sIdx];
                    const routines = session.routines || [];

                    ensureSpace(22);

                    // Cabecera de Sesión
                    pdf.setFillColor(255, 241, 241);
                    pdf.rect(margin, y, contentWidth, 8, 'F');
                    pdf.setFillColor(255, 77, 77);
                    pdf.rect(margin, y, 1.8, 8, 'F');

                    pdf.setFont('helvetica', 'bold');
                    pdf.setFontSize(10.5);
                    pdf.setTextColor(200, 35, 35);
                    const sessionLabel = sanitizePdfText(`Sesión ${sIdx + 1}: ${session.name || ''}`);
                    pdf.text(sessionLabel, margin + 4.5, y + 5.5);
                    y += 11;

                    if (routines.length === 0) {
                        pdf.setFont('helvetica', 'italic');
                        pdf.setFontSize(9);
                        pdf.setTextColor(130, 130, 130);
                        pdf.text('Sin rutinas en esta sesión.', margin + 3, y + 2);
                        y += 8;
                        continue;
                    }

                    for (let rIdx = 0; rIdx < routines.length; rIdx++) {
                        const routine = routines[rIdx];
                        const exercises = routine.exercises || [];

                        ensureSpace(18);

                        // Título de Rutina
                        pdf.setFillColor(255, 77, 77);
                        pdf.rect(margin, y + 0.5, 1, 4.5, 'F');
                        pdf.setFont('helvetica', 'bold');
                        pdf.setFontSize(9.5);
                        pdf.setTextColor(40, 40, 40);
                        pdf.text(sanitizePdfText(routine.name || `Rutina ${rIdx + 1}`), margin + 3, y + 4);
                        y += 6.5;

                        if (exercises.length === 0) {
                            pdf.setFont('helvetica', 'italic');
                            pdf.setFontSize(8.5);
                            pdf.setTextColor(130, 130, 130);
                            pdf.text('Sin ejercicios en esta rutina.', margin + 3, y + 2.5);
                            y += 7;
                            continue;
                        }

                        drawTableHeader();

                        for (let eIdx = 0; eIdx < exercises.length; eIdx++) {
                            const item = exercises[eIdx];
                            const exNum = item.exercise?.number;
                            const exName = sanitizePdfText(item.exercise?.name || 'Ejercicio');
                            const exFullText = exNum != null ? `Nº ${exNum} - ${exName}` : exName;

                            const machine = item.machine || item.exercise?.machines?.[0];
                            const zone = getMachineZone(machine?.number);
                            const machineText = machine?.number != null
                                ? sanitizePdfText(`Máq. ${machine.number}${zone ? ` (${zone.name})` : ''}`)
                                : '-';

                            const repsRaw = Array.isArray(item.reps) ? item.reps.join(' - ') : (item.reps ?? '-');
                            const repsText = sanitizePdfText(repsRaw);
                            const seriesText = sanitizePdfText(item.series ?? '-');
                            const restText = item.restingTime != null ? `${sanitizePdfText(item.restingTime)}s` : '-';

                            let weightsText = '-';
                            let hasLoggedWeight = false;
                            if (showWeights) {
                                const exerciseLogsForItem = (session.exerciseLogs || []).filter(
                                    (log: AnyType) => log.exerciseId === item.exerciseId
                                );
                                if (exerciseLogsForItem.length > 0) {
                                    const weightBySeries = new Map<number, number>();
                                    exerciseLogsForItem.forEach((log: AnyType) => {
                                        const idx = typeof log.seriesIndex === 'number' ? log.seriesIndex : 0;
                                        weightBySeries.set(idx, log.weight);
                                    });
                                    const totalSeries = Math.max(
                                        Number(item.series) || 0,
                                        ...Array.from(weightBySeries.keys()).map(k => k + 1)
                                    );
                                    const seriesWeights: string[] = [];
                                    for (let idx = 0; idx < totalSeries; idx++) {
                                        const w = weightBySeries.get(idx);
                                        seriesWeights.push(w != null ? String(w) : '-');
                                    }
                                    weightsText = sanitizePdfText(seriesWeights.join(' - '));
                                    hasLoggedWeight = true;
                                }
                            }

                            pdf.setFont('helvetica', 'bold');
                            pdf.setFontSize(8.5);
                            const exLines = pdf.splitTextToSize(exFullText, colExW);

                            pdf.setFont('helvetica', 'normal');
                            pdf.setFontSize(8);
                            const maqLines = pdf.splitTextToSize(machineText, colMaqW);
                            const repsLines = pdf.splitTextToSize(repsText, colRepsW);
                            const weightLines = showWeights ? pdf.splitTextToSize(weightsText, colWeightsW) : [];

                            const lineCount = Math.max(
                                exLines.length,
                                maqLines.length,
                                repsLines.length,
                                showWeights ? weightLines.length : 1
                            );
                            const rowHeight = Math.max(7.5, lineCount * 4.2 + 3.5);

                            if (y + rowHeight > maxY) {
                                pdf.addPage();
                                y = topMargin;
                                drawTableHeader();
                            }

                            if (eIdx % 2 === 1) {
                                pdf.setFillColor(250, 250, 250);
                                pdf.rect(margin, y, contentWidth, rowHeight, 'F');
                            }

                            const textTopY = y + 4.8;

                            pdf.setFont('helvetica', 'bold');
                            pdf.setFontSize(8.5);
                            pdf.setTextColor(25, 25, 25);
                            pdf.text(exLines, colExX, textTopY);

                            pdf.setFont('helvetica', 'normal');
                            pdf.setFontSize(8);
                            pdf.setTextColor(70, 70, 70);
                            pdf.text(maqLines, colMaqX, textTopY);
                            pdf.text(seriesText, colSeriesX, textTopY, { align: 'center' });
                            pdf.text(repsLines, colRepsX, textTopY, { align: 'center' });
                            if (showWeights) {
                                pdf.setFont('helvetica', hasLoggedWeight ? 'bold' : 'normal');
                                pdf.setTextColor(hasLoggedWeight ? 25 : 140, hasLoggedWeight ? 25 : 140, hasLoggedWeight ? 25 : 140);
                                pdf.text(weightLines, colWeightsX, textTopY, { align: 'center' });
                                pdf.setFont('helvetica', 'normal');
                                pdf.setTextColor(70, 70, 70);
                            }
                            pdf.text(restText, colRestX, textTopY, { align: 'center' });

                            pdf.setDrawColor(235, 235, 235);
                            pdf.setLineWidth(0.2);
                            pdf.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);

                            y += rowHeight;
                        }

                        y += 4.5;
                    }

                    y += 3;
                }

                y += 3;
            }

            // 3. Pie de página con numeración en todas las páginas
            const totalPages = pdf.internal.getNumberOfPages();
            for (let p = 1; p <= totalPages; p++) {
                pdf.setPage(p);
                pdf.setDrawColor(255, 77, 77);
                pdf.setLineWidth(0.4);
                pdf.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);

                pdf.setFont('helvetica', 'normal');
                pdf.setFontSize(8);
                pdf.setTextColor(120, 120, 120);
                pdf.text('TITAN CLUB - Tu asistente de entrenamiento personal', margin, pageHeight - 8);
                pdf.text(`Página ${p} de ${totalPages}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
            }

            const safeFilename = (sanitizePdfText(fullPlan.name) || 'Plan')
                .replace(/[^a-zA-Z0-9_-]+/g, '_')
                .replace(/^_+|_+$/g, '');
            pdf.save(`${safeFilename || 'Plan'}_Plan.pdf`);

            if (onComplete) onComplete();
        } catch (error) {
            console.error('Error generating PDF:', error);
            alert('Error al generar el PDF. Revisa la consola para más detalles.');
        } finally {
            setExporting(false);
        }
    };

    const buttonLabel = label || 'Descargar PDF';
    const defaultBg = prominent ? '#ff4d4d' : 'rgba(255, 77, 77, 0.1)';
    const defaultColor = prominent ? '#fff' : '#ff4d4d';
    const hoverBg = prominent ? '#e03e3e' : '#ff4d4d';

    return (
        <button
            onClick={exportPDF}
            disabled={exporting}
            className="pdf-download-btn"
            style={{
                backgroundColor: exporting ? '#333' : defaultBg,
                color: exporting ? '#ccc' : defaultColor,
                border: prominent ? '1px solid #ff6b6b' : '1px solid #ff4d4d',
                padding: prominent ? '12px 24px' : '8px 16px',
                borderRadius: prominent ? '12px' : '8px',
                fontSize: prominent ? '1rem' : '0.85rem',
                cursor: exporting ? 'wait' : 'pointer',
                fontWeight: 'bold',
                transition: 'all 0.2s',
                marginTop: prominent ? '16px' : '10px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: prominent ? '8px' : '5px',
                opacity: exporting ? 0.8 : 1,
                boxShadow: prominent ? '0 6px 20px rgba(255, 77, 77, 0.3)' : 'none',
            }}
            onMouseOver={(e) => {
                if (exporting) return;
                e.currentTarget.style.backgroundColor = hoverBg;
                e.currentTarget.style.color = '#fff';
            }}
            onMouseOut={(e) => {
                if (exporting) return;
                e.currentTarget.style.backgroundColor = defaultBg;
                e.currentTarget.style.color = defaultColor;
            }}
        >
            <span>{exporting ? '⏳' : '🖨️'}</span> {exporting ? 'Generando PDF...' : buttonLabel}
        </button>
    );
}
