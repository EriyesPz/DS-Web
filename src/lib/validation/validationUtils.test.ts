import { describe, expect, it } from "vitest";
import {
  dniHondurasSchema,
  emailSchema,
  phoneHondurasSchema,
  sanitizeNumberInput,
} from "./validationUtils";

describe("phoneHondurasSchema", () => {
  it("acepta teléfonos de 8 dígitos que inician en 2, 3, 8 o 9", () => {
    for (const telefonoValido of ["22345678", "32345678", "88345678", "98765432"]) {
      expect(phoneHondurasSchema.safeParse(telefonoValido).success, telefonoValido).toBe(true);
    }
  });

  it("acepta teléfonos con guion o espacios", () => {
    expect(phoneHondurasSchema.safeParse("9876-5432").success).toBe(true);
    expect(phoneHondurasSchema.safeParse("9876 5432").success).toBe(true);
  });

  it("es opcional: acepta vacío y undefined", () => {
    expect(phoneHondurasSchema.safeParse("").success).toBe(true);
    expect(phoneHondurasSchema.safeParse(undefined).success).toBe(true);
  });

  it("rechaza teléfonos con prefijo inválido o longitud incorrecta, con mensaje en español", () => {
    for (const telefonoInvalido of ["12345678", "9876543", "987654321", "abcdefgh"]) {
      const resultado = phoneHondurasSchema.safeParse(telefonoInvalido);
      expect(resultado.success, telefonoInvalido).toBe(false);
      if (!resultado.success) {
        expect(resultado.error.issues[0].message).toContain("teléfono de Honduras");
      }
    }
  });
});

describe("dniHondurasSchema", () => {
  it("acepta un DNI válido con o sin guiones", () => {
    expect(dniHondurasSchema.safeParse("0801-1990-12345").success).toBe(true);
    expect(dniHondurasSchema.safeParse("0801199012345").success).toBe(true);
  });

  it("es opcional: acepta vacío", () => {
    expect(dniHondurasSchema.safeParse("").success).toBe(true);
  });

  it("rechaza un DNI con departamento inexistente, con mensaje en español", () => {
    const resultado = dniHondurasSchema.safeParse("1901-1990-12345");
    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(resultado.error.issues[0].message).toContain("DNI de Honduras inválido");
    }
  });
});

describe("emailSchema", () => {
  it("acepta un correo válido y le quita los espacios alrededor", () => {
    const resultado = emailSchema.safeParse("  usuario@dominio.com  ");
    expect(resultado.success).toBe(true);
    if (resultado.success) expect(resultado.data).toBe("usuario@dominio.com");
  });

  it("rechaza el correo vacío con mensaje de presencia", () => {
    const resultado = emailSchema.safeParse("");
    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(resultado.error.issues[0].message).toContain("obligatorio");
    }
  });

  it("rechaza correos con formato inválido, con mensaje de sintaxis", () => {
    for (const correoInvalido of ["sin-arroba", "usuario@", "@dominio.com", "usuario@dominio"]) {
      const resultado = emailSchema.safeParse(correoInvalido);
      expect(resultado.success, correoInvalido).toBe(false);
      if (!resultado.success) {
        expect(resultado.error.issues[0].message).toContain("correo electrónico válida");
      }
    }
  });
});

describe("sanitizeNumberInput", () => {
  it("devuelve el valor de respaldo para vacío, nulo, indefinido o no numérico", () => {
    expect(sanitizeNumberInput("")).toBe(0);
    expect(sanitizeNumberInput(null, 5)).toBe(5);
    expect(sanitizeNumberInput(undefined, 7)).toBe(7);
    expect(sanitizeNumberInput("abc", 9)).toBe(9);
  });

  it("convierte números y cadenas numéricas", () => {
    expect(sanitizeNumberInput("12.5")).toBe(12.5);
    expect(sanitizeNumberInput(40)).toBe(40);
  });
});
