import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

interface Formulario {
    business_name: string;
    phone: string;
    /** Texto digitado; aceita vírgula ("32,5"). */
    default_commission: string;
    monthly_goal: number | null;
    charge_message_template: string;
}

function doPerfil(perfil: VoraProfile): Formulario {
    return {
        business_name: perfil.business_name ?? "",
        phone: perfil.phone ?? "",
        default_commission: perfil.default_commission === null ? "" : String(perfil.default_commission).replace(".", ","),
        monthly_goal: perfil.monthly_goal,
        charge_message_template: perfil.charge_message_template ?? "",
    };
}

/**
 * Configurações da conta. Tudo é gravado no perfil dela no banco (vora_profiles),
 * então vale em qualquer aparelho e nunca se mistura com o de outra conta.
 */
const SettingsPage = () => {
    const { user, profile, refreshProfile } = useAuth();
    const { toast } = useToast();
    const [form, setForm] = useState<Formulario | null>(null);
    const [formError, setFormError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    // O formulário nasce do perfil assim que ele chega e não é sobrescrito enquanto ela digita
    useEffect(() => {
        if (profile) setForm((atual) => atual ?? doPerfil(profile));
    }, [profile]);

    if (!form) {
        return (
            <div className="flex h-32 items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
        );
    }

    const mudar = <K extends keyof Formulario>(campo: K, valor: Formulario[K]) => setForm({ ...form, [campo]: valor });

    const handleSave = async () => {
        if (!user) return;
        const comissao = form.default_commission.trim();
        const parsed = profileSchema.safeParse({
            business_name: form.business_name.trim() || null,
            phone: form.phone,
            // Texto que não vira número segue como NaN, para o schema recusar com a mensagem certa
            default_commission: comissao === "" ? null : parseMoneyBR(comissao) ?? NaN,
            monthly_goal: form.monthly_goal,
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
        } catch (err) {
            toast({ title: "As configurações não foram salvas", description: traduzErro(err), variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="mx-auto max-w-2xl space-y-6 pb-20">
            <div>
                <h1 className="text-2xl font-semibold tracking-tight">Configurações</h1>
                <p className="text-sm text-muted-foreground">Ficam guardadas na sua conta e valem em qualquer aparelho.</p>
            </div>

            <Card>
                <CardHeader className="pb-4">
                    <CardTitle className="text-base">Meus dados</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="config-negocio">Nome do negócio</Label>
                            <Input id="config-negocio" placeholder="Ex.: Cosméticos da Maria" value={form.business_name} onChange={(e) => mudar("business_name", e.target.value)} maxLength={120} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="config-telefone">Telefone</Label>
                            <Input id="config-telefone" type="tel" inputMode="tel" placeholder="(00) 00000-0000" value={form.phone} onChange={(e) => mudar("phone", e.target.value)} maxLength={20} />
                        </div>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="config-email">E-mail de entrada</Label>
                        <Input id="config-email" value={user?.email ?? ""} disabled />
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader className="pb-4">
                    <CardTitle className="text-base">Vendas</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                        <Label htmlFor="config-comissao">Comissão padrão (%)</Label>
                        <Input id="config-comissao" inputMode="decimal" placeholder="30" value={form.default_commission} onChange={(e) => mudar("default_commission", e.target.value.replace(/[^\d.,]/g, ""))} maxLength={6} />
                        <p className="text-xs text-muted-foreground">Usada para sugerir o custo na entrada de produtos em lote.</p>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="config-meta">Meta do mês (R$)</Label>
                        <MoneyInput id="config-meta" value={form.monthly_goal} onChange={(v) => mudar("monthly_goal", v)} />
                        <p className="text-xs text-muted-foreground">Quanto você quer vender por mês.</p>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader className="pb-4">
                    <CardTitle className="text-base">Texto da cobrança</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                    <Label htmlFor="config-cobranca" className="sr-only">Texto da cobrança</Label>
                    <Textarea
                        id="config-cobranca"
                        rows={4}
                        maxLength={1000}
                        placeholder={MODELO_COBRANCA_PADRAO}
                        value={form.charge_message_template}
                        onChange={(e) => mudar("charge_message_template", e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                        É a mensagem do botão de cobrar no WhatsApp. O sistema troca {"{nome}"}, {"{valor}"}, {"{situacao}"} (vence ou venceu) e {"{vencimento}"} pelos dados da parcela. Vazio, vale o texto de exemplo acima.
                    </p>
                    {form.charge_message_template !== "" && (
                        <Button variant="ghost" size="sm" onClick={() => mudar("charge_message_template", "")} className="-ml-2 active:scale-95 transition-transform">
                            Voltar ao texto padrão
                        </Button>
                    )}
                </CardContent>
            </Card>

            {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
            <div className="flex justify-end">
                <Button onClick={handleSave} disabled={isSaving} className="gap-1.5 active:scale-95 transition-transform">
                    {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                    Salvar configurações
                </Button>
            </div>
        </div>
    );
};

export default SettingsPage;
