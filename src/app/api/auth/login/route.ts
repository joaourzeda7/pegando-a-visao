import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  checkLoginRateLimit,
  clearLoginAttempts,
  createSessionToken,
  getSessionCookieOptions,
  recordFailedLogin,
  verifyPassword,
} from "@/lib/auth";

const loginSchema = z.object({
  password: z.string().min(1, "Informe a senha."),
});

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip") || "local";
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rate = checkLoginRateLimit(ip);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Muitas tentativas. Tente novamente em ${Math.ceil(
          (rate.retryAfterSec || 60) / 60
        )} min.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSec || 60) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Senha obrigatória." },
      { status: 400 }
    );
  }

  try {
    const valid = await verifyPassword(parsed.data.password);
    if (!valid) {
      recordFailedLogin(ip);
      return NextResponse.json({ error: "Senha incorreta." }, { status: 401 });
    }

    clearLoginAttempts(ip);
    const token = await createSessionToken();
    const response = NextResponse.json({ ok: true });
    response.cookies.set({
      ...getSessionCookieOptions(),
      value: token,
    });
    return response;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Erro de configuração de autenticação no servidor." },
      { status: 500 }
    );
  }
}
