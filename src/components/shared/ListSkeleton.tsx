import { Skeleton } from "@/components/ui/skeleton";

/** Linhas de espera de um card de lista, enquanto os dados carregam. Vai dentro de um SectionCard. */
export function ListSkeleton() {
    return (
        <div className="space-y-3 p-4" aria-busy="true">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
        </div>
    );
}
