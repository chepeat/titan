import { createServerClient } from '@supabase/ssr';
import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';

function getSafeRedirectPath(nextParam: string | null): string {
    if (!nextParam || !nextParam.startsWith('/') || nextParam.startsWith('//')) {
        return '/reset-password';
    }
    return nextParam;
}

function getRedirectOrigin(request: NextRequest): string {
    const forwardedHost = request.headers.get('x-forwarded-host');
    const forwardedProto = request.headers.get('x-forwarded-proto') ?? 'https';

    if (process.env.NODE_ENV !== 'development' && forwardedHost) {
        return `${forwardedProto}://${forwardedHost}`;
    }

    return request.nextUrl.origin;
}

export async function GET(request: NextRequest) {
    const { searchParams } = request.nextUrl;
    const code = searchParams.get('code');
    const tokenHash = searchParams.get('token_hash');
    const type = searchParams.get('type') as EmailOtpType | null;
    const nextPath = getSafeRedirectPath(searchParams.get('next'));
    const origin = getRedirectOrigin(request);

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
        return NextResponse.redirect(`${origin}/login?error=config_error`);
    }

    const cookiesToSet: Array<{ name: string; value: string; options?: Parameters<NextResponse['cookies']['set']>[2] }> = [];

    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
        cookies: {
            getAll() {
                return request.cookies.getAll();
            },
            setAll(cookies) {
                cookies.forEach(({ name, value, options }) => {
                    cookiesToSet.push({ name, value, options });
                });
            },
        },
    });

    let authError: Error | null = null;

    if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) authError = error;
    } else if (tokenHash && type) {
        const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type,
        });
        if (error) authError = error;
    } else {
        authError = new Error('Missing recovery code or token');
    }

    if (authError) {
        console.error('Auth callback error:', authError.message);
        return NextResponse.redirect(`${origin}/login?error=recovery_failed`);
    }

    const response = NextResponse.redirect(`${origin}${nextPath}`);
    cookiesToSet.forEach(({ name, value, options }) => {
        response.cookies.set(name, value, options);
    });

    return response;
}
