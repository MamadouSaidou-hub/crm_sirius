import type {
  CarteGriseExtracted,
  CniExtracted,
  OcrResult,
  PasseportExtracted,
  PermisExtracted,
} from "./types";
import {
  mockExtractCarteGrise,
  mockExtractCni,
  mockExtractPasseport,
  mockExtractPermis,
} from "./mock";

/**
 * Document extraction façade. Points at the mock today — swap for a Claude
 * Vision call (via a server-side API route) once the Anthropic key is wired.
 */
export async function extractCarteGrise(
  file: File,
): Promise<OcrResult<CarteGriseExtracted>> {
  return mockExtractCarteGrise(file);
}

export async function extractCni(file: File): Promise<OcrResult<CniExtracted>> {
  return mockExtractCni(file);
}

export async function extractPermis(
  file: File,
): Promise<OcrResult<PermisExtracted>> {
  return mockExtractPermis(file);
}

export async function extractPasseport(
  file: File,
): Promise<OcrResult<PasseportExtracted>> {
  return mockExtractPasseport(file);
}

/** Age in whole years at today, from an ISO birth date. */
export function ageFromBirthDate(isoDate: string): number | null {
  const birth = new Date(isoDate);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const beforeBirthday =
    now.getMonth() < birth.getMonth() ||
    (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate());
  if (beforeBirthday) age -= 1;
  return age;
}

/** AXA voyage age band (child < 18 ; senior 70+ ; adult otherwise). */
export function axaBandFromAge(age: number): "child" | "adult" | "senior" {
  if (age < 18) return "child";
  if (age >= 70) return "senior";
  return "adult";
}

/** NSIA voyage age tier (child/adult/senior1/senior2) from an age. */
export function nsiaTierFromAge(
  age: number,
): "child" | "adult" | "senior1" | "senior2" {
  if (age < 18) return "child";
  if (age <= 65) return "adult";
  if (age <= 75) return "senior1";
  return "senior2";
}

/** Threshold below which a field is flagged for a second look. */
export const CONFIDENCE_WARN_THRESHOLD = 0.8;
