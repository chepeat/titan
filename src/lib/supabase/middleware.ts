import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
    let response = NextResponse.next({
        request: {
            headers: request.headers,
        },
    })

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    if (!supabaseUrl || !supabaseAnonKey) {
        // En middleware, si faltan las variables, no podemos hacer mucho más que dejar pasar la petición
        // o fallar. Pero lo ideal es que el desarrollador vea el error en logs.
        console.error('CRITICAL: Faltan las variables de entorno de Supabase en Middleware.')
        return response
    }

    const supabase = createServerClient(
        supabaseUrl,
        supabaseAnonKey,
        {
            cookies: {
                get(name: string) {
                    return request.cookies.get(name)?.value
                },
                set(name: string, value: string, options: CookieOptions) {
                    request.cookies.set({
                        name,
                        value,
                        ...options,
                    })
                    response = NextResponse.next({
                        request: {
                            headers: request.headers,
                        },
                    })
                    response.cookies.set({
                        name,
                        value,
                        ...options,
                    })
                },
                remove(name: string, options: CookieOptions) {
                    request.cookies.set({
                        name,
                        value: '',
                        ...options,
                    })
                    response = NextResponse.next({
                        request: {
                            headers: request.headers,
                        },
                    })
                    response.cookies.set({
                        name,
                        value: '',
                        ...options,
                    })
                },
            },
        }
    )

    const { data: { user } } = await supabase.auth.getUser()

    // Si Supabase redirige a la raíz con ?code=... (p. ej. recuperación de contraseña), enviarlo al callback
    if (!user && request.nextUrl.pathname === '/' && request.nextUrl.searchParams.has('code')) {
        const callbackUrl = new URL('/auth/callback', request.url)
        callbackUrl.search = request.nextUrl.search
        return NextResponse.redirect(callbackUrl)
    }

    // Redirigir a login si no hay usuario y no estamos en la página de login
    if (!user && !request.nextUrl.pathname.startsWith('/login') && request.nextUrl.pathname !== '/auth/callback') {
        return NextResponse.redirect(new URL('/login', request.url))
    }

    // Redirigir a reset-password si el usuario debe cambiar su contraseña
    if (
        user?.user_metadata?.mustChangePassword &&
        !request.nextUrl.pathname.startsWith('/reset-password') &&
        request.nextUrl.pathname !== '/auth/callback'
    ) {
        return NextResponse.redirect(new URL('/reset-password', request.url))
    }

    return response
}
