/** Extracted document types for the OCR pipeline (mock today, real LLM tomorrow). */

export type OcrDocumentType = "carte_grise" | "cni" | "permis" | "passeport";

/** Confidence score per extracted field, 0..1. Below 0.8 → the UI nudges the user to double-check. */
export type FieldConfidence<T> = Partial<Record<keyof T, number>>;

export interface CarteGriseExtracted {
  immatriculation: string;
  marque: string;
  modele: string;
  fiscalPower: number;
  energie: "essence" | "diesel" | "hybride" | "electrique";
  seats: number;
  firstRegistrationYear: number;
  numeroChassis: string;
  proprietaire: string;
  adresse: string;
}

export interface CniExtracted {
  nom: string;
  prenom: string;
  dateNaissance: string;
  numeroPiece: string;
  adresse: string;
}

export interface PermisExtracted {
  nom: string;
  prenom: string;
  dateObtention: string;
  categories: string[];
}

export interface PasseportExtracted {
  nom: string;
  prenom: string;
  dateNaissance: string;
  numeroPasseport: string;
  nationalite: string;
  dateExpiration: string;
}

export type OcrResult<T> =
  | { ok: true; data: T; confidence: FieldConfidence<T> }
  | { ok: false; error: string };
