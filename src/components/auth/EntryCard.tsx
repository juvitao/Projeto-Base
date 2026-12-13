import type { ReactNode } from "react";
import { VoraLogo } from "@/components/VoraLogo";

interface Props {
    title: string;
    /** Uma frase curta embaixo do título. */
    text: string;
    children: ReactNode;
}

/** Moldura das telas de fora do sistema (entrar, criar conta, endereço que não existe): um card só, com a marca em cima. */
export function EntryCard({ title, text, children }: Props) {
    return (
        <main className="grid min-h-dvh place-items-center bg-background px-4 py-6">
            <div className="w-full max-w-[400px] overflow-hidden rounded-2xl border border-border bg-card">
                <div className="flex min-h-[72px] items-center border-b border-border px-5">
                    <VoraLogo size="md" />
                </div>
                <div className="space-y-5 p-5">
                    <div className="space-y-1">
                        <h1 className="text-title">{title}</h1>
                        <p className="text-sm text-muted-foreground">{text}</p>
                    </div>
                    {children}
                </div>
            </div>
        </main>
    );
}
