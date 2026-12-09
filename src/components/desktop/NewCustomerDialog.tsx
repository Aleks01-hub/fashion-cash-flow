import { useEffect, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useStore } from "@/lib/store";
import type { Customer, Size } from "@/lib/mock-data";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  customer?: Customer | null;
};

export function NewCustomerDialog({ open, onOpenChange, customer }: Props) {
  const { addCustomer, updateCustomer } = useStore();
  const editing = !!customer;
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [cpf, setCpf] = useState("");
  const [address, setAddress] = useState("");
  const [size, setSize] = useState<Size>("M");
  const [birthDate, setBirthDate] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(customer?.name ?? "");
    setWhatsapp(customer?.whatsapp ?? "");
    setCpf(customer?.cpf ?? "");
    setAddress(customer?.address ?? "");
    setSize(customer?.preferredSize ?? "M");
    setBirthDate(customer?.birthDate ?? "");
    setNotes(customer?.notes ?? "");
  }, [open, customer]);

  const reset = () => {
    setName("");
    setWhatsapp("");
    setCpf("");
    setAddress("");
    setSize("M");
    setBirthDate("");
    setNotes("");
  };

  const [saving, setSaving] = useState(false);
  // Fichas antigas podem não ter data de nascimento; ela só é exigida no cadastro novo.
  const ready = !!name.trim() && !!whatsapp.trim() && (editing || !!birthDate) && !saving;

  const save = async () => {
    if (!ready) return;
    const data = {
      name: name.trim(),
      whatsapp: whatsapp.trim(),
      cpf: cpf.trim(),
      address: address.trim(),
      preferredSize: size,
      birthDate,
      notes: notes.trim(),
    };
    if (editing && customer) {
      updateCustomer(customer.id, data);
    } else {
      setSaving(true);
      const created = await addCustomer({ ...data, av: null });
      setSaving(false);
      if (!created) return;
    }
    reset();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Editar cliente" : "Novo cliente"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Nome *</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <Label>WhatsApp *</Label>
            <Input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
          </div>
          <div>
            <Label>CPF</Label>
            <Input value={cpf} onChange={(e) => setCpf(e.target.value)} />
          </div>
          <div>
            <Label>Tamanho</Label>
            <select
              className="mt-1 h-10 w-full rounded-md border bg-background px-3"
              value={size}
              onChange={(e) => setSize(e.target.value as Size)}
            >
              {["PP", "P", "M", "G", "GG", "36", "38", "40", "42", "44", "46", "48"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <Label>Endereço</Label>
            <Input value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div>
            <Label>Data de nascimento{editing ? "" : " *"}</Label>
            <Input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
          </div>
          <div>
            <Label>Observações</Label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        <Button onClick={save} disabled={!ready}>
          {editing ? <Pencil className="mr-2 h-4 w-4" /> : <Plus className="mr-2 h-4 w-4" />}
          {editing ? "Salvar alterações" : "Cadastrar cliente"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
