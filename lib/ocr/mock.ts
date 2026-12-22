import type {
  CarteGriseExtracted,
  CniExtracted,
  OcrResult,
  PasseportExtracted,
  PermisExtracted,
} from "./types";

/** Simulates network/vision latency so the UX feels realistic. */
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A plausible Senegalese "carte grise" payload — enough to pre-fill the auto form. */
export async function mockExtractCarteGrise(
  _file: File,
): Promise<OcrResult<CarteGriseExtracted>> {
  await wait(1600);
  return {
    ok: true,
    data: {
      immatriculation: "DK-4521-AB",
      marque: "Toyota",
      modele: "Corolla",
      fiscalPower: 7,
      energie: "essence",
      seats: 5,
      firstRegistrationYear: 2018,
      numeroChassis: "JTDBR32E720123456",
      proprietaire: "Mamadou Diallo",
      adresse: "Dakar, Médina, Rue 11 x 18",
    },
    confidence: {
      immatriculation: 0.98,
      marque: 0.95,
      modele: 0.92,
      fiscalPower: 0.9,
      energie: 0.88,
      seats: 0.96,
      firstRegistrationYear: 0.85,
      numeroChassis: 0.78,
      proprietaire: 0.9,
      adresse: 0.72,
    },
  };
}

export async function mockExtractCni(_file: File): Promise<OcrResult<CniExtracted>> {
  await wait(1400);
  return {
    ok: true,
    data: {
      nom: "Diallo",
      prenom: "Mamadou",
      dateNaissance: "1988-07-14",
      numeroPiece: "1 234 5678 00123",
      adresse: "Dakar, Médina",
    },
    confidence: { nom: 0.97, prenom: 0.97, dateNaissance: 0.9, numeroPiece: 0.95, adresse: 0.8 },
  };
}

/** A plausible Senegalese passport — adult traveler by default. */
export async function mockExtractPasseport(
  _file: File,
): Promise<OcrResult<PasseportExtracted>> {
  await wait(1500);
  return {
    ok: true,
    data: {
      nom: "Diallo",
      prenom: "Mamadou",
      dateNaissance: "1988-07-14",
      numeroPasseport: "A01234567",
      nationalite: "SEN",
      dateExpiration: "2032-04-10",
    },
    confidence: {
      nom: 0.97,
      prenom: 0.97,
      dateNaissance: 0.95,
      numeroPasseport: 0.9,
      nationalite: 0.98,
      dateExpiration: 0.88,
    },
  };
}

export async function mockExtractPermis(
  _file: File,
): Promise<OcrResult<PermisExtracted>> {
  await wait(1400);
  return {
    ok: true,
    data: {
      nom: "Diallo",
      prenom: "Mamadou",
      dateObtention: "2012-05-02",
      categories: ["B"],
    },
    confidence: { nom: 0.95, prenom: 0.95, dateObtention: 0.88, categories: 0.9 },
  };
}
