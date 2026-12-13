import { useTheme } from "next-themes";
import { Switch } from "@/components/ui/switch";

/** Chave "Modo escuro". Na primeira visita vale o tema do aparelho; depois, o que ela escolher aqui. */
export function ThemeSwitch({ id }: { id: string }) {
    const { resolvedTheme, setTheme } = useTheme();
    return (
        <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-medium">
            Modo escuro
            <Switch
                id={id}
                checked={resolvedTheme === "dark"}
                onCheckedChange={(ligado) => setTheme(ligado ? "dark" : "light")}
            />
        </label>
    );
}
