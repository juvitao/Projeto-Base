import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EntryCard } from "@/components/auth/EntryCard";

interface Props {
    title: string;
    text: string;
    submitLabel: string;
    /** "entrar" preenche com a senha guardada no aparelho; "criar" pede senha nova. */
    mode: "entrar" | "criar";
    isLoading: boolean;
    onSubmit: (email: string, senha: string) => void;
    /** Caminho para a outra tela: a pergunta e o link. */
    other: { question: string; label: string; to: string };
}

/** Formulário de e-mail e senha, o mesmo em Entrar e em Criar conta. */
export function AuthForm({ title, text, submitLabel, mode, isLoading, onSubmit, other }: Props) {
    const [email, setEmail] = useState("");
    const [senha, setSenha] = useState("");

    const enviar = (e: FormEvent) => {
        e.preventDefault();
        onSubmit(email, senha);
    };

    return (
        <EntryCard title={title} text={text}>
            <form onSubmit={enviar} className="space-y-4">
                <div className="space-y-2">
                    <Label htmlFor="email">E-mail</Label>
                    <Input id="email" type="email" inputMode="email" autoComplete="email" placeholder="seu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={isLoading} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="password">Senha</Label>
                    <Input id="password" type="password" autoComplete={mode === "entrar" ? "current-password" : "new-password"} value={senha} onChange={(e) => setSenha(e.target.value)} required minLength={6} disabled={isLoading} />
                    {mode === "criar" && <p className="text-sm text-muted-foreground">Pelo menos 6 letras ou números.</p>}
                </div>
                <Button type="submit" className="w-full" disabled={isLoading}>
                    {isLoading && <Loader2 className="animate-spin" />}
                    {isLoading ? "Aguarde" : submitLabel}
                </Button>
            </form>
            <p className="text-center text-sm text-muted-foreground">
                {other.question}{" "}
                <Link to={other.to} className="inline-flex min-h-11 items-center rounded-full px-1 font-medium text-primary transition-opacity hover:opacity-80 active:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    {other.label}
                </Link>
            </p>
        </EntryCard>
    );
}
