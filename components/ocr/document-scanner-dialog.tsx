"use client";

import { useRef, useState } from "react";
import { FileImage, Loader2, Sparkles, Upload, X } from "lucide-react";
import { toast } from "sonner";
import {
  extractCarteGrise,
  extractPasseport,
} from "@/lib/ocr/extract";
import type {
  CarteGriseExtracted,
  FieldConfidence,
  OcrDocumentType,
  OcrResult,
  PasseportExtracted,
} from "@/lib/ocr/types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** One prop shape per supported document type: the parent receives the matching payload. */
type CarteGriseProps = {
  documentType: "carte_grise";
  onExtracted: (
    data: CarteGriseExtracted,
    confidence: FieldConfidence<CarteGriseExtracted>,
  ) => void;
};
type PasseportProps = {
  documentType: "passeport";
  onExtracted: (
    data: PasseportExtracted,
    confidence: FieldConfidence<PasseportExtracted>,
  ) => void;
};

type DocumentScannerDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
} & (CarteGriseProps | PasseportProps);

const ACCEPTED = "image/jpeg,image/png,image/webp,application/pdf";
const MAX_MB = 10;

const TITLES: Record<Extract<OcrDocumentType, "carte_grise" | "passeport">, string> = {
  carte_grise: "Scanner la carte grise",
  passeport: "Scanner le passeport",
};

/** Upload a document photo/PDF and run it through the OCR pipeline. */
export function DocumentScannerDialog(props: DocumentScannerDialogProps) {
  const { open, onOpenChange, documentType } = props;
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setFile(null);
    setPreview(null);
    setExtracting(false);
    setDragOver(false);
  };

  const pick = (f: File) => {
    if (f.size > MAX_MB * 1024 * 1024) {
      toast.error(`Fichier trop lourd (max ${MAX_MB} Mo).`);
      return;
    }
    setFile(f);
    if (f.type.startsWith("image/")) {
      const url = URL.createObjectURL(f);
      setPreview(url);
    } else {
      setPreview(null);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) pick(f);
  };

  const run = async () => {
    if (!file) return;
    setExtracting(true);
    try {
      if (props.documentType === "carte_grise") {
        const result: OcrResult<CarteGriseExtracted> = await extractCarteGrise(file);
        if (!result.ok) {
          toast.error(result.error || "Extraction impossible.");
          return;
        }
        props.onExtracted(result.data, result.confidence);
      } else {
        const result: OcrResult<PasseportExtracted> = await extractPasseport(file);
        if (!result.ok) {
          toast.error(result.error || "Extraction impossible.");
          return;
        }
        props.onExtracted(result.data, result.confidence);
      }
      toast.success("Informations extraites — vérifiez les champs surlignés.");
      onOpenChange(false);
      reset();
    } catch {
      toast.error("Extraction impossible. Réessayez avec une image plus nette.");
    } finally {
      setExtracting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-sirius-gold" />
            {TITLES[documentType]}
          </DialogTitle>
          <DialogDescription>
            Déposez une photo ou un PDF du document. Les champs du formulaire se
            rempliront automatiquement — vous n&apos;aurez plus qu&apos;à vérifier.
          </DialogDescription>
        </DialogHeader>

        {!file ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            onClick={() => inputRef.current?.click()}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-10 text-center transition-colors",
              dragOver
                ? "border-sirius-gold bg-sirius-gold/5"
                : "border-border hover:border-sirius-gold/50",
            )}
          >
            <div className="rounded-full bg-sirius-gold/10 p-3">
              <Upload className="h-6 w-6 text-sirius-gold" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium">
                Glissez le document ici ou cliquez pour parcourir
              </p>
              <p className="text-xs text-muted-foreground">
                JPG, PNG ou PDF · 10 Mo max
              </p>
            </div>
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) pick(f);
              }}
            />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-lg border border-border bg-muted/30">
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={preview}
                  alt="Aperçu du document"
                  className="max-h-80 w-full object-contain"
                />
              ) : (
                <div className="flex items-center gap-3 p-6">
                  <FileImage className="h-10 w-10 text-sirius-teal" />
                  <div>
                    <p className="text-sm font-medium">{file.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {(file.size / 1024 / 1024).toFixed(2)} Mo
                    </p>
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={reset}
                className="absolute right-2 top-2 rounded-full bg-background/90 p-1 text-muted-foreground hover:text-foreground"
                aria-label="Retirer le fichier"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              Vérifiez que le document est lisible, bien éclairé et cadré avant
              de lancer l&apos;extraction.
            </p>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button onClick={run} disabled={!file || extracting}>
            {extracting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Extraction en cours…
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Extraire les informations
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
