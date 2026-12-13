import { useTheme } from "next-themes";
import { SwitchField } from "@/components/shared/SwitchField";

/** Chave "Modo escuro". Na primeira visita vale o tema do aparelho; depois, o que ela escolher aqui. */
export function ThemeSwitch({ id, className = "text-sm" }: { id: string; className?: string }) {
    const { resolvedTheme, setTheme } = useTheme();
    return (
        <SwitchField
            id={id}
            title="Modo escuro"
            checked={resolvedTheme === "dark"}
            onCheckedChange={(ligado) => setTheme(ligado ? "dark" : "light")}
            className={className}
        />
    );
}
