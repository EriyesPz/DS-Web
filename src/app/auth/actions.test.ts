import { beforeEach, describe, expect, it, vi } from "vitest";

// redirect() de Next.js lanza una excepción para cortar la ejecución; se imita ese comportamiento.
vi.mock("next/navigation", () => ({
  redirect: vi.fn((destino: string) => {
    throw new Error(`REDIRECCION:${destino}`);
  }),
}));

const iniciarSesionConClave = vi.fn();
const registrarUsuario = vi.fn();
const cerrarSesion = vi.fn();
const insertarPerfil = vi.fn();

vi.mock("@/lib/supabase-server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      signInWithPassword: iniciarSesionConClave,
      signUp: registrarUsuario,
      signOut: cerrarSesion,
    },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }),
      insert: insertarPerfil,
    }),
  }),
}));

import { loginAction, logoutAction, signUpAction } from "./actions";

function crearFormulario(campos: Record<string, string>): FormData {
  const formulario = new FormData();
  for (const [nombre, valor] of Object.entries(campos)) formulario.set(nombre, valor);
  return formulario;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("loginAction", () => {
  const credenciales = { email: "ana@correo.com", password: "Clave-Segura-1" };

  it("pide completar los campos cuando falta el correo o la contraseña", async () => {
    const sinCorreo = await loginAction(null, crearFormulario({ email: "", password: "x" }));
    const sinClave = await loginAction(null, crearFormulario({ email: "a@b.com", password: "" }));
    expect(sinCorreo).toEqual({ error: "Por favor completa todos los campos." });
    expect(sinClave).toEqual({ error: "Por favor completa todos los campos." });
    expect(iniciarSesionConClave).not.toHaveBeenCalled();
  });

  it("informa credenciales incorrectas sin revelar si el correo existe", async () => {
    iniciarSesionConClave.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    const resultado = await loginAction(null, crearFormulario(credenciales));
    expect(resultado).toEqual({ error: "Correo o contraseña incorrectos." });
  });

  it("informa que se debe confirmar el correo", async () => {
    iniciarSesionConClave.mockResolvedValue({ error: { message: "Email not confirmed" } });
    const resultado = await loginAction(null, crearFormulario(credenciales));
    expect(resultado).toEqual({ error: "Debes confirmar tu correo antes de iniciar sesión." });
  });

  it("devuelve un mensaje genérico ante errores desconocidos, sin filtrar detalles internos", async () => {
    iniciarSesionConClave.mockResolvedValue({ error: { message: "fallo interno: tabla auth.users bloqueada" } });
    const resultado = await loginAction(null, crearFormulario(credenciales));
    expect(resultado?.error).toBe("Ocurrió un error al iniciar sesión. Intenta de nuevo.");
    expect(resultado?.error).not.toContain("auth.users");
  });

  it("redirige a /administracion cuando el inicio de sesión es exitoso", async () => {
    iniciarSesionConClave.mockResolvedValue({ error: null });
    await expect(loginAction(null, crearFormulario(credenciales))).rejects.toThrow(
      "REDIRECCION:/administracion"
    );
  });

  it("respeta la ruta interna solicitada en 'next'", async () => {
    iniciarSesionConClave.mockResolvedValue({ error: null });
    await expect(
      loginAction(null, crearFormulario({ ...credenciales, next: "/administracion/pacientes" }))
    ).rejects.toThrow("REDIRECCION:/administracion/pacientes");
  });

  // Seguridad (OWASP A01 - redirección abierta): 'next' nunca debe llevar a otro sitio.
  it("ignora destinos externos en 'next' y redirige a /administracion", async () => {
    iniciarSesionConClave.mockResolvedValue({ error: null });
    const destinosMaliciosos = ["https://sitio-malicioso.com", "//sitio-malicioso.com", "/auth/login", "javascript:alert(1)"];
    for (const destino of destinosMaliciosos) {
      await expect(
        loginAction(null, crearFormulario({ ...credenciales, next: destino })),
        destino
      ).rejects.toThrow("REDIRECCION:/administracion");
    }
  });
});

describe("signUpAction", () => {
  const datosRegistro = {
    fullName: "Ana Pérez",
    email: "ana@correo.com",
    password: "Clave-Segura-1",
    confirmPassword: "Clave-Segura-1",
  };

  it("pide completar todos los campos obligatorios", async () => {
    const resultado = await signUpAction(null, crearFormulario({ ...datosRegistro, fullName: "" }));
    expect(resultado?.error).toContain("completa todos los campos obligatorios");
    expect(registrarUsuario).not.toHaveBeenCalled();
  });

  it("rechaza contraseñas de menos de 8 caracteres", async () => {
    const resultado = await signUpAction(
      null,
      crearFormulario({ ...datosRegistro, password: "corta", confirmPassword: "corta" })
    );
    expect(resultado?.error).toContain("al menos 8 caracteres");
    expect(registrarUsuario).not.toHaveBeenCalled();
  });

  it("rechaza cuando las contraseñas no coinciden", async () => {
    const resultado = await signUpAction(
      null,
      crearFormulario({ ...datosRegistro, confirmPassword: "Otra-Clave-123" })
    );
    expect(resultado?.error).toContain("no coinciden");
    expect(registrarUsuario).not.toHaveBeenCalled();
  });

  it("informa cuando el correo ya está registrado", async () => {
    registrarUsuario.mockResolvedValue({ data: {}, error: { message: "User already registered" } });
    const resultado = await signUpAction(null, crearFormulario(datosRegistro));
    expect(resultado?.error).toContain("ya se encuentra registrado");
  });

  // Seguridad (OWASP A05/A09): no se deben exponer al usuario mensajes internos del proveedor.
  it("no expone mensajes técnicos internos cuando el registro falla", async () => {
    registrarUsuario.mockResolvedValue({
      data: {},
      error: { message: "Database error saving new user (constraint perfiles_rol_fkey)" },
    });
    const resultado = await signUpAction(null, crearFormulario(datosRegistro));
    expect(resultado?.error).toBeTruthy();
    expect(resultado?.error).not.toContain("perfiles_rol_fkey");
  });

  it("redirige a /auth/sin-acceso cuando el registro es exitoso", async () => {
    registrarUsuario.mockResolvedValue({
      data: { user: { id: "usuario-1", identities: [{}] }, session: null },
      error: null,
    });
    insertarPerfil.mockResolvedValue({ error: null });
    await expect(signUpAction(null, crearFormulario(datosRegistro))).rejects.toThrow(
      "REDIRECCION:/auth/sin-acceso"
    );
  });
});

describe("logoutAction", () => {
  it("cierra la sesión y redirige a /auth/login", async () => {
    cerrarSesion.mockResolvedValue({ error: null });
    await expect(logoutAction()).rejects.toThrow("REDIRECCION:/auth/login");
    expect(cerrarSesion).toHaveBeenCalledTimes(1);
  });
});
