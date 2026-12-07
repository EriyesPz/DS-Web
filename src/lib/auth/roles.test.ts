import { describe, expect, it } from "vitest";
import { APP_ROLES, isAppRole, resolveAppRole } from "./roles";

describe("isAppRole", () => {
  it("acepta todos los roles definidos en el sistema", () => {
    for (const rolValido of APP_ROLES) {
      expect(isAppRole(rolValido)).toBe(true);
    }
  });

  it("acepta el rol sin importar mayúsculas o minúsculas", () => {
    expect(isAppRole("ADMIN")).toBe(true);
  });

  it("rechaza valores vacíos, nulos o desconocidos", () => {
    expect(isAppRole(null)).toBe(false);
    expect(isAppRole(undefined)).toBe(false);
    expect(isAppRole("")).toBe(false);
    expect(isAppRole("superusuario")).toBe(false);
  });
});

describe("resolveAppRole", () => {
  it("usa 'voluntario' (el rol de menor privilegio) cuando no hay datos de rol", () => {
    expect(resolveAppRole(null)).toBe("voluntario");
    expect(resolveAppRole(undefined)).toBe("voluntario");
    expect(resolveAppRole([])).toBe("voluntario");
  });

  it("resuelve roles recibidos como texto", () => {
    expect(resolveAppRole("ADMIN")).toBe("admin");
    expect(resolveAppRole("administrador")).toBe("admin");
    expect(resolveAppRole("Médico General")).toBe("atencion_pacientes");
    expect(resolveAppRole("odontólogo")).toBe("atencion_pacientes");
    expect(resolveAppRole("texto desconocido")).toBe("voluntario");
  });

  it("resuelve administrador cuando el rol es superadmin, sin importar el nombre", () => {
    expect(resolveAppRole({ nombre: "Cualquier cosa", es_superadmin: true })).toBe("admin");
  });

  it("resuelve los roles dinámicos de la tabla roles por su nombre", () => {
    expect(resolveAppRole({ nombre: "Administrador" })).toBe("admin");
    expect(resolveAppRole({ nombre: "Coordinador" })).toBe("coordinador");
    expect(resolveAppRole({ nombre: "Encargado de Farmacia" })).toBe("encargado_farmacia");
    expect(resolveAppRole({ nombre: "Encargado de Bodega" })).toBe("encargado_bodega");
    expect(resolveAppRole({ nombre: "Atención de Pacientes" })).toBe("atencion_pacientes");
  });

  it("toma el primer elemento cuando Supabase devuelve la relación como arreglo", () => {
    expect(resolveAppRole([{ nombre: "Coordinador" }, { nombre: "Administrador" }])).toBe("coordinador");
  });

  it("devuelve 'voluntario' para nombres de rol desconocidos", () => {
    expect(resolveAppRole({ nombre: "Visitante" })).toBe("voluntario");
    expect(resolveAppRole({ nombre: null })).toBe("voluntario");
  });

  // Seguridad: un nombre de rol NO debería otorgar administrador solo por contener la
  // palabra "admin" dentro de otro texto (escalada de privilegios por coincidencia parcial).
  it("no otorga administrador a un rol que solo contiene la palabra 'admin' en su nombre", () => {
    expect(resolveAppRole({ nombre: "Asistente administrativo" })).not.toBe("admin");
  });
});
