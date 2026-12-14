import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { FormSheet } from "@/components/shared/FormSheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { useAuth, type VoraProfile } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { traduzErro } from "@/lib/errors";
import { parseMoneyBR } from "@/lib/financial-utils";
import { MODELO_COBRANCA_PADRAO } from "@/lib/whatsapp";
import { profileSchema } from "@/lib/schemas/profile";
import { primeiraMensagem } from "@/lib/schemas/common";

export type SecaoDasConfiguracoes = "dados" | "vendas" | "cobranca";

const TEXTOS: Record<SecaoDasConfiguracoes, { titulo: string; apoio: string }> = {
    dados: { titulo: "Meus dados", apoio: "O nome e o telefone do seu negócio." },
    vendas: { titulo: "Metas do mês e comissão", apoio: "Quanto você quer vender e lucrar, e quanto ganha em cada venda." },
    cobranca: { titulo: "Texto da cobrança", apoio: "A mensagem do botão de cobrar no WhatsApp." },
};

interface Formulario {
    business_name: string;
    phone: string;
    /** Texto digitado; aceita vírgula ("32,5"). */
    default_commission: string;
    monthly_goal: number | null;
    monthly_profit_goal: number | null;
    charge_message_template: string;
}

interface Props {
    secao: SecaoDasConfiguracoes;
    profile: VoraProfile;
    onClose: () => void;
}

/**
 * Folha de uma parte das configurações. Tudo é gravado no perfil dela no banco (vora_profiles),
 * então vale em qualquer aparelho e nunca se mistura com o de outra conta.
 * Montar só enquanto aberta: o formulário nasce do perfil recebido.
 */
export function SettingsSheet({ secao, profile, onClose }: Props) {
    const { user, refreshProfile } = useAuth();
    const { toast } = useToast();
    const [form, setForm] = useState<Formulario>({
        business_name: profile.business_name ?? "",
        phone: profile.phone ?? "",
        default_commission: profile.default_commission === null ? "" : String(profile.default_commission).replace(".", ","),
        monthly_goal: profile.monthly_goal,
        monthly_profit_goal: profile.monthly_profit_goal,
        charge_message_template: profile.charge_message_template ?? "",
    });
    const [formError, setFormError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const mudar = <K extends keyof Formulario>(campo: K, valor: Formulario[K]) => setForm({ ...form, [campo]: valor });

    const handleSave = async (e: FormEvent) => {
        e.preventDefault();
        if (!user) return;
        const comissao = form.default_commission.trim();
        const parsed = profileSchema.safeParse({
            business_name: form.business_name.trim() || null,
            phone: form.phone,
            // Texto que não vira número segue como NaN, para o schema recusar com a mensagem certa
            default_commission: comissao === "" ? null : parseMoneyBR(comissao) ?? NaN,
            monthly_goal: form.monthly_goal,
            monthly_profit_goal: form.monthly_profit_goal,
            charge_message_template: form.charge_message_template.trim() || null,
        });
        if (!parsed.success) {
            setFormError(primeiraMensagem(parsed.error));
            return;
        }
        setFormError(null);
        setIsSaving(true);
        try {
            const { error } = await supabase.from("vora_profiles").update(parsed.data).eq("user_id", user.id).select("id").single();
            if (error) throw error;
            await refreshProfile();
            toast({ title: "Configurações salvas" });
            onClose();
        } catch (err) {
            toast({ title: "As configurações não foram salvas", description: traduzErro(err), variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <FormSheet
            open
            onClose={onClose}
            title={TEXTOS[secao].titulo}
            description={TEXTOS[secao].apoio}
            onSubmit={handleSave}
            busy={isSaving}
            footer={
                <Button type="submit" disabled={isSaving}>
                    {isSaving && <Loader2 className="animate-spin" />}
                    Salvar
                </Button>
            }
        >
            {secao === "dados" && (
                <>
                    <div className="space-y-2">
                        <Label htmlFor="config-negocio">Nome do negócio</Label>
                        <Input id="config-negocio" placeholder="Ex.: Cosméticos da Maria" value={form.business_name} onChange={(e) => mudar("business_name", e.target.value)} maxLength={120} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="config-telefone">Telefone</Label>
                        <Input id="config-telefone" type="tel" inputMode="tel" placeholder="(00) 00000-0000" value={form.phone} onChange={(e) => mudar("phone", e.target.value)} maxLength={20} />
                    </div>
                </>
            )}
            {secao === "vendas" && (
                <>
                    <div className="space-y-2">
                        <Label htmlFor="config-meta">Meta de vendas do mês</Label>
                        <MoneyInput id="config-meta" value={form.monthly_goal} onChange={(v) => mudar("monthly_goal", v)} />
                        <p className="text-sm text-muted-foreground">Quanto você quer vender por mês. Aparece no Início.</p>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="config-meta-lucro">Meta de lucro do mês</Label>
                        <MoneyInput id="config-meta-lucro" value={form.monthly_profit_goal} onChange={(v) => mudar("monthly_profit_goal", v)} />
                        <p className="text-sm text-muted-foreground">Quanto você quer lucrar no mês. O Início mostra quanto lucrar por dia, de segunda a sexta.</p>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="config-comissao">Comissão padrão (%)</Label>
                        <Input id="config-comissao" inputMode="decimal" placeholder="30" value={form.default_commission} onChange={(e) => mudar("default_commission", e.target.value.replace(/[^\d.,]/g, ""))} maxLength={6} />
                        <p className="text-sm text-muted-foreground">Usada para sugerir o custo na entrada de produtos em lote.</p>
                    </div>
                </>
            )}
            {secao === "cobranca" && (
                <div className="space-y-2">
                    <Label htmlFor="config-cobranca">Mensagem</Label>
                    <Textarea
                        id="config-cobranca"
                        rows={7}
                        maxLength={1000}
                        placeholder={MODELO_COBRANCA_PADRAO}
                        value={form.charge_message_template}
                        onChange={(e) => mudar("charge_message_template", e.target.value)}
                    />
                    <p className="text-sm text-muted-foreground">
                        O sistema troca {"{nome}"}, {"{valor}"}, {"{situacao}"} (vence ou venceu) e {"{vencimento}"} pelos dados da parcela. Vazio, vale o texto de exemplo acima.
                    </p>
                    {form.charge_message_template !== "" && (
                        <Button type="button" variant="link" size="sm" onClick={() => mudar("charge_message_template", "")} className="-ml-2 px-2">
                            Voltar ao texto padrão
                        </Button>
                    )}
                </div>
            )}
            {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}
        </FormSheet>
    );
}
