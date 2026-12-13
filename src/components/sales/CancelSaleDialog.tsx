import { useState } from "react";
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Loader2 } from "lucide-react";
import { formatBRL } from "@/lib/financial-utils";
import { cancelSaleSchema } from "@/lib/schemas/sale";
import { primeiraMensagem } from "@/lib/schemas/common";
import { efeitosDeDesfazer, type Venda } from "@/hooks/useSales";

interface Props {
    sale: Venda;
    isCancelling: boolean;
    onClose: () => void;
    onConfirm: (dados: { reason: string; devolver_dinheiro: boolean }) => void;
}

/**
 * Cancelar mantém a venda no histórico; pede o motivo e pergunta do dinheiro que já entrou.
 * Quem usa só monta este diálogo enquanto ele está aberto.
 */
export function CancelSaleDialog({ sale, isCancelling, onClose, onConfirm }: Props) {
    const [reason, setReason] = useState("");
    const [devolveu, setDevolveu] = useState("sim");
    const [formError, setFormError] = useState<string | null>(null);

    const efeitos = efeitosDeDesfazer(sale);
    const confirmar = () => {
        const parsed = cancelSaleSchema.safeParse({ reason, devolver_dinheiro: devolveu === "sim" });
        if (!parsed.success) {
            setFormError(primeiraMensagem(parsed.error));
            return;
        }
        setFormError(null);
        onConfirm({ reason: parsed.data.reason, devolver_dinheiro: parsed.data.devolver_dinheiro });
    };

    return (
        <AlertDialog open onOpenChange={(aberto) => !aberto && !isCancelling && onClose()}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Cancelar a venda #{sale.display_id}?</AlertDialogTitle>
                    <AlertDialogDescription>
                        Venda de {formatBRL(sale.total_amount)} para {sale.client_name ?? "cliente avulsa"}. Ela continua na lista, marcada como cancelada
                        {efeitos.length > 0 ? `: ${efeitos.join(" e ")}.` : "."}
                    </AlertDialogDescription>
                </AlertDialogHeader>

                <div className="space-y-4">
                    {sale.received > 0 && (
                        <div className="space-y-2">
                            <Label className="text-sm font-medium">Ela já pagou {formatBRL(sale.received)}. Você devolveu o dinheiro?</Label>
                            <RadioGroup value={devolveu} onValueChange={setDevolveu} className="gap-2">
                                <label className="flex items-start gap-2 text-sm cursor-pointer rounded-2xl border p-2.5 hover:bg-muted/50 active:bg-muted transition-transform border-border bg-card">
                                    <RadioGroupItem value="sim" className="mt-0.5" />
                                    <span>Devolvi. Lança {formatBRL(sale.received)} como saída no caixa de hoje.</span>
                                </label>
                                <label className="flex items-start gap-2 text-sm cursor-pointer rounded-2xl border p-2.5 hover:bg-muted/50 active:bg-muted transition-transform border-border bg-card">
                                    <RadioGroupItem value="nao" className="mt-0.5" />
                                    <span>Não devolvi. O dinheiro continua no caixa.</span>
                                </label>
                            </RadioGroup>
                        </div>
                    )}
                    <div className="space-y-1.5">
                        <Label htmlFor="motivo-cancelamento" className="text-sm font-medium">Motivo</Label>
                        <Textarea
                            id="motivo-cancelamento"
                            placeholder="Ex.: cliente desistiu"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            rows={2}
                            maxLength={200}
                            className="resize-none"
                        />
                        {formError && <p role="alert" className="text-caption text-destructive-text">{formError}</p>}
                    </div>
                </div>

                <AlertDialogFooter>
                    <AlertDialogCancel disabled={isCancelling} className="active:scale-95 transition-transform">Voltar</AlertDialogCancel>
                    <Button variant="destructive" onClick={confirmar} disabled={isCancelling} className="gap-1.5 active:scale-95 transition-transform">
                        {isCancelling && <Loader2 className="h-4 w-4 animate-spin" />}
                        Cancelar venda
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
