import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/shared/SectionCard";
import { Camera, Loader2, RefreshCw, Sparkles } from "lucide-react";

interface Props {
    isAnalyzing: boolean;
    onAnalyze: (file: File) => void;
}

const MAX_DIMENSION = 1024;
const JPEG_QUALITY = 0.8;

/**
 * Redimensiona a imagem mantendo aspect ratio, retorna um File JPEG.
 * Limita o maior lado a 1024 px e a qualidade a 0,8: equilibra tamanho (50 a 150 KB)
 * e legibilidade para a leitura automática.
 */
async function resizeImage(file: File): Promise<File> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = dataUrl;
    });

    const ratio = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
    const w = Math.round(img.width * ratio);
    const h = Math.round(img.height * ratio);

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("O navegador não conseguiu preparar a foto");
    ctx.drawImage(img, 0, 0, w, h);

    return new Promise<File>((resolve, reject) => {
        canvas.toBlob(
            (blob) => {
                if (!blob) return reject(new Error("Falha ao gerar JPEG"));
                resolve(new File([blob], "photo.jpg", { type: "image/jpeg" }));
            },
            "image/jpeg",
            JPEG_QUALITY
        );
    });
}

export function PhotoCaptureStep({ isAnalyzing, onAnalyze }: Props) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [preview, setPreview] = useState<string | null>(null);
    const [resizedFile, setResizedFile] = useState<File | null>(null);

    const handleFile = async (file: File) => {
        try {
            const resized = await resizeImage(file);
            setResizedFile(resized);
            setPreview(URL.createObjectURL(resized));
        } catch (err) {
            console.error("Erro ao processar foto:", err);
        }
    };

    const reset = () => {
        if (preview) URL.revokeObjectURL(preview);
        setPreview(null);
        setResizedFile(null);
        if (inputRef.current) inputRef.current.value = "";
    };

    return (
        <SectionCard title="Por foto">
            <div className="space-y-3 p-4">
                <p className="text-sm text-muted-foreground">
                    Coloque os produtos lado a lado, com o nome e a marca aparecendo. Luz boa ajuda muito. A foto é apagada depois da leitura.
                </p>
                <input
                    ref={inputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    hidden
                    onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleFile(f);
                    }}
                />
                {!preview ? (
                    <Button onClick={() => inputRef.current?.click()} className="w-full">
                        <Camera /> Tirar ou escolher foto
                    </Button>
                ) : (
                    <>
                        <img src={preview} alt="Foto escolhida" className="max-h-72 w-full rounded-lg border border-border bg-background object-contain" />
                        <div className="grid gap-2 sm:grid-cols-2">
                            <Button onClick={() => resizedFile && onAnalyze(resizedFile)} disabled={isAnalyzing || !resizedFile}>
                                {isAnalyzing ? <Loader2 className="animate-spin" /> : <Sparkles />}
                                {isAnalyzing ? "Lendo a foto..." : "Ler os produtos"}
                            </Button>
                            <Button variant="outline" onClick={reset} disabled={isAnalyzing}>
                                <RefreshCw /> Trocar foto
                            </Button>
                        </div>
                    </>
                )}
            </div>
        </SectionCard>
    );
}
