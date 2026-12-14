import { MessageCircle } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { linkWhatsApp } from "@/lib/whatsapp";

interface Props extends Pick<ButtonProps, "variant" | "size" | "className"> {
    telefone: string | null | undefined;
    /** Texto já montado (mensagemDaParcela, relatorioDeCobranca...). */
    mensagem: string;
    rotulo?: string;
}

/**
 * Abre o WhatsApp da cliente com a cobrança escrita. Sem telefone que sirva,
 * o botão continua na tela, desabilitado e dizendo o que falta.
 */
export function WhatsAppChargeButton({ telefone, mensagem, rotulo = "Cobrar no WhatsApp", variant = "outline", size = "sm", className = "" }: Props) {
    const link = linkWhatsApp(telefone, mensagem);

    if (!link) {
        return (
            <div className="min-w-0 space-y-1 text-center">
                <Button variant={variant} size={size} className={className} disabled>
                    <MessageCircle /> {rotulo}
                </Button>
                <p className="text-caption text-muted-foreground">Sem telefone válido no cadastro.</p>
            </div>
        );
    }

    return (
        <Button asChild variant={variant} size={size} className={className}>
            <a href={link} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                <MessageCircle /> {rotulo}
            </a>
        </Button>
    );
}
