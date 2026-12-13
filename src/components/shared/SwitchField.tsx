import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

interface Props {
    id: string;
    title: string;
    /** Frase de apoio embaixo do título. */
    text?: string;
    checked: boolean;
    onCheckedChange: (ligado: boolean) => void;
    className?: string;
}

/** Chave de ligar e desligar: a linha inteira é o rótulo e responde ao toque (44 px ou mais). */
export function SwitchField({ id, title, text, checked, onCheckedChange, className }: Props) {
    return (
        <label
            htmlFor={id}
            className={cn("flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg text-base font-medium transition-opacity hover:opacity-80 active:opacity-60", className)}
        >
            <span className="min-w-0 flex-1">
                <span className="block">{title}</span>
                {text && <span className="block text-sm font-normal text-muted-foreground">{text}</span>}
            </span>
            <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
        </label>
    );
}
