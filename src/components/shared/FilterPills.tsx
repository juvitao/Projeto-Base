interface Props<T extends string> {
    /** Nome do grupo para leitor de tela. Ex.: "Escolher a lista". */
    label: string;
    options: readonly { id: T; label: string }[];
    value: T;
    onChange: (id: T) => void;
}

/** Filtro em pílulas (no lugar de abas e selects). Sem espaço na fileira, as pílulas descem para a linha de baixo: nenhuma fica cortada. */
export function FilterPills<T extends string>({ label, options, value, onChange }: Props<T>) {
    return (
        <div role="group" aria-label={label} className="flex flex-wrap gap-2">
            {options.map((o) => (
                <button
                    key={o.id}
                    type="button"
                    aria-pressed={value === o.id}
                    onClick={() => onChange(o.id)}
                    className={`h-11 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${value === o.id ? "border-foreground bg-foreground text-background" : "border-border bg-card text-foreground hover:bg-muted"}`}
                >
                    {o.label}
                </button>
            ))}
        </div>
    );
}
