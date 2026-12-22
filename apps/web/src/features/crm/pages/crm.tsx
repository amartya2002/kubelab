import { Building2, Contact, Handshake, Pencil, Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { Button } from "@ui/ui/button";
import { EmptyState } from "@ui/ui/empty-state";
import { Input } from "@ui/ui/input";
import { Metric, MetricBand } from "@ui/ui/metric";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { Panel } from "@ui/ui/panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@ui/ui/tabs";
import { Textarea } from "@ui/ui/textarea";
import type { CrmCompany, CrmContact, CrmOpportunity, CrmStage } from "@/shared/api/types";
import { Choice } from "@/shared/components/choice";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { FormDialog } from "@/shared/components/form-dialog";
import { Labeled } from "@/shared/components/labeled";
import { money, shortDate } from "@/shared/lib/format";
import { ErrorNotice, Loading, useAction, useDebounced } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";

const NONE = "none";

function CompanyDialog({ open, onOpenChange, company, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; company?: CrmCompany; onSaved: () => void }) {
  const { api } = useWorkspace();
  const [f, setF] = React.useState({ name: "", domain: "", industry: "", notes: "" });
  React.useEffect(() => { if (open) setF(company ? { name: company.name, domain: company.domain, industry: company.industry, notes: company.notes } : { name: "", domain: "", industry: "", notes: "" }); }, [open, company]);
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={company ? "Edit company" : "New company"} onSubmit={async () => { if (company) await api.updateCompany(company.id, f); else await api.createCompany(f); onSaved(); }}>
      {(e) => (<>
        <Labeled label="Name" htmlFor="co-name" error={e.name}><Input id="co-name" required value={f.name} onChange={(x) => setF({ ...f, name: x.target.value })} autoFocus /></Labeled>
        <div className="grid gap-4 sm:grid-cols-2">
          <Labeled label="Website" htmlFor="co-dom" error={e.domain}><Input id="co-dom" placeholder="example.com" value={f.domain} onChange={(x) => setF({ ...f, domain: x.target.value })} /></Labeled>
          <Labeled label="Industry" htmlFor="co-ind" error={e.industry}><Input id="co-ind" value={f.industry} onChange={(x) => setF({ ...f, industry: x.target.value })} /></Labeled>
        </div>
        <Labeled label="Notes" htmlFor="co-notes" error={e.notes}><Textarea id="co-notes" rows={3} value={f.notes} onChange={(x) => setF({ ...f, notes: x.target.value })} /></Labeled>
      </>)}
    </FormDialog>
  );
}

function ContactDialog({ open, onOpenChange, contact, companies, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; contact?: CrmContact; companies: CrmCompany[]; onSaved: () => void }) {
  const { api } = useWorkspace();
  const [f, setF] = React.useState({ name: "", email: "", phone: "", title: "", companyId: NONE, notes: "" });
  React.useEffect(() => { if (open) setF(contact ? { name: contact.name, email: contact.email, phone: contact.phone, title: contact.title, companyId: contact.companyId ?? NONE, notes: contact.notes } : { name: "", email: "", phone: "", title: "", companyId: NONE, notes: "" }); }, [open, contact]);
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={contact ? "Edit contact" : "New contact"} wide onSubmit={async () => { const body = { ...f, companyId: f.companyId === NONE ? "" : f.companyId }; if (contact) await api.updateContact(contact.id, body); else await api.createContact(body); onSaved(); }}>
      {(e) => (<>
        <div className="grid gap-4 sm:grid-cols-2">
          <Labeled label="Name" htmlFor="ct-name" error={e.name}><Input id="ct-name" required value={f.name} onChange={(x) => setF({ ...f, name: x.target.value })} autoFocus /></Labeled>
          <Labeled label="Job title" htmlFor="ct-title" error={e.title}><Input id="ct-title" value={f.title} onChange={(x) => setF({ ...f, title: x.target.value })} /></Labeled>
          <Labeled label="Email" htmlFor="ct-email" error={e.email}><Input id="ct-email" type="email" value={f.email} onChange={(x) => setF({ ...f, email: x.target.value })} /></Labeled>
          <Labeled label="Phone" htmlFor="ct-phone" error={e.phone}><Input id="ct-phone" value={f.phone} onChange={(x) => setF({ ...f, phone: x.target.value })} /></Labeled>
        </div>
        <Labeled label="Company"><Choice aria-label="Company" value={f.companyId} onChange={(v) => setF({ ...f, companyId: v })} options={[{ value: NONE, label: "No company" }, ...companies.map((c) => ({ value: c.id, label: c.name }))]} /></Labeled>
        <Labeled label="Notes" htmlFor="ct-notes" error={e.notes}><Textarea id="ct-notes" rows={2} value={f.notes} onChange={(x) => setF({ ...f, notes: x.target.value })} /></Labeled>
      </>)}
    </FormDialog>
  );
}

function OpportunityDialog({ open, onOpenChange, opportunity, stages, companies, contacts, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; opportunity?: CrmOpportunity; stages: CrmStage[]; companies: CrmCompany[]; contacts: CrmContact[]; onSaved: () => void }) {
  const { api } = useWorkspace();
  const [f, setF] = React.useState({ title: "", stageId: "", value: "", companyId: NONE, contactId: NONE, closeDate: "", notes: "" });
  React.useEffect(() => {
    if (open) setF(opportunity ? { title: opportunity.title, stageId: opportunity.stageId, value: String(opportunity.valueCents / 100), companyId: opportunity.companyId ?? NONE, contactId: opportunity.contactId ?? NONE, closeDate: opportunity.closeDate, notes: opportunity.notes } : { title: "", stageId: stages[0]?.id ?? "", value: "", companyId: NONE, contactId: NONE, closeDate: "", notes: "" });
  }, [open, opportunity, stages]);
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={opportunity ? "Edit opportunity" : "New opportunity"} wide submitDisabled={!f.stageId}
      onSubmit={async () => {
        const body = { title: f.title, stageId: f.stageId, valueCents: Math.round((Number(f.value) || 0) * 100), companyId: f.companyId === NONE ? "" : f.companyId, contactId: f.contactId === NONE ? "" : f.contactId, closeDate: f.closeDate, notes: f.notes, currency: opportunity?.currency || "USD" };
        if (opportunity) await api.updateOpportunity(opportunity.id, body); else await api.createOpportunity(body);
        onSaved();
      }}>
      {(e) => (<>
        <Labeled label="Title" htmlFor="op-title" error={e.title}><Input id="op-title" required value={f.title} onChange={(x) => setF({ ...f, title: x.target.value })} autoFocus /></Labeled>
        <div className="grid gap-4 sm:grid-cols-3">
          <Labeled label="Stage" error={e.stageId}><Choice aria-label="Stage" value={f.stageId} onChange={(v) => setF({ ...f, stageId: v })} options={stages.map((s) => ({ value: s.id, label: s.name }))} /></Labeled>
          <Labeled label="Value (USD)" htmlFor="op-value" error={e.valueCents}><Input id="op-value" type="number" min={0} step="1" value={f.value} onChange={(x) => setF({ ...f, value: x.target.value })} /></Labeled>
          <Labeled label="Close date" htmlFor="op-close" error={e.closeDate}><Input id="op-close" type="date" value={f.closeDate} onChange={(x) => setF({ ...f, closeDate: x.target.value })} /></Labeled>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Labeled label="Company"><Choice aria-label="Company" value={f.companyId} onChange={(v) => setF({ ...f, companyId: v })} options={[{ value: NONE, label: "No company" }, ...companies.map((c) => ({ value: c.id, label: c.name }))]} /></Labeled>
          <Labeled label="Contact"><Choice aria-label="Contact" value={f.contactId} onChange={(v) => setF({ ...f, contactId: v })} options={[{ value: NONE, label: "No contact" }, ...contacts.map((c) => ({ value: c.id, label: c.name }))]} /></Labeled>
        </div>
        <Labeled label="Notes" htmlFor="op-notes" error={e.notes}><Textarea id="op-notes" rows={2} value={f.notes} onChange={(x) => setF({ ...f, notes: x.target.value })} /></Labeled>
      </>)}
    </FormDialog>
  );
}

export function CrmPage() {
  const { api } = useWorkspace();
  const [q, setQ] = React.useState("");
  const search = useDebounced(q.trim(), 250);
  const summary = useWorkspaceRead(["crm", "summary"], (a) => a.crmSummary());
  const stagesRead = useWorkspaceRead(["crm", "stages"], (a) => a.crmStages());
  const opps = useWorkspaceRead(["crm", "opportunities"], (a) => a.opportunities({ limit: 500 }));
  const contacts = useWorkspaceRead(["crm", "contacts", search], (a) => a.contacts({ q: search || undefined, limit: 500 }));
  const companies = useWorkspaceRead(["crm", "companies", search], (a) => a.companies({ q: search || undefined, limit: 500 }));
  const allCompanies = useWorkspaceRead(["crm", "companies", "all"], (a) => a.companies({ limit: 500 }));
  const allContacts = useWorkspaceRead(["crm", "contacts", "all"], (a) => a.contacts({ limit: 500 }));
  const [dialog, setDialog] = React.useState<{ kind: "company"; item?: CrmCompany } | { kind: "contact"; item?: CrmContact } | { kind: "opportunity"; item?: CrmOpportunity } | null>(null);
  const { run } = useAction();
  const reload = () => { summary.reload(); opps.reload(); contacts.reload(); companies.reload(); allCompanies.reload(); allContacts.reload(); };
  const stages = stagesRead.data?.items ?? [];
  const companyName = new Map((allCompanies.data?.items ?? []).map((c) => [c.id, c.name]));
  if ((summary.loading && !summary.data) || (stagesRead.loading && !stagesRead.data)) return <Loading shape="rows" page />;
  if (!summary.data) return <ErrorNotice error={summary.error} onRetry={reload} />;
  const s = summary.data;
  const moveTo = (o: CrmOpportunity, stageId: string) => run(async () => { await api.updateOpportunity(o.id, { title: o.title, stageId, valueCents: o.valueCents, companyId: o.companyId ?? "", contactId: o.contactId ?? "", closeDate: o.closeDate, notes: o.notes, currency: o.currency }); reload(); }, undefined, `move-${o.id}`);
  const add = (kind: "company" | "contact" | "opportunity") => () => setDialog({ kind });
  return (
    <PageContainer>
      <PageHeader title="CRM" description="Contacts, companies and opportunities. Deliberately lightweight." />
      <MetricBand>
        <Metric label="Open pipeline" value={money(s.openValueCents)} icon={<Handshake />} />
        <Metric label="Opportunities" value={String(s.opportunities)} />
        <Metric label="Contacts" value={String(s.contacts)} icon={<Contact />} />
        <Metric label="Companies" value={String(s.companies)} icon={<Building2 />} />
      </MetricBand>
      <Tabs defaultValue="pipeline">
        <div className="flex flex-wrap items-center gap-3">
          <TabsList variant="line"><TabsTrigger value="pipeline">Pipeline</TabsTrigger><TabsTrigger value="contacts">Contacts</TabsTrigger><TabsTrigger value="companies">Companies</TabsTrigger></TabsList>
          <Input aria-label="Search CRM" placeholder="Search contacts and companies" className="ml-auto w-64" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>

        <TabsContent value="pipeline" className="mt-4">
          <div className="mb-3 flex justify-end"><Button onClick={add("opportunity")}><Plus /> New opportunity</Button></div>
          <div className="grid gap-4 overflow-x-auto pb-2 md:grid-flow-col md:auto-cols-[minmax(240px,1fr)]">
            {stages.map((st) => {
              const col = (opps.data?.items ?? []).filter((o) => o.stageId === st.id);
              const total = col.reduce((n, o) => n + o.valueCents, 0);
              return (
                <section key={st.id} aria-label={st.name} className="flex min-w-0 flex-col rounded-xl bg-sunken/60 p-2" data-testid="stage-column" data-stage={st.name}>
                  <h3 className="flex items-center gap-2 px-2 py-1.5 text-xs font-semibold">{st.name}<span className="font-normal text-muted-foreground">{col.length} · {money(total)}</span></h3>
                  <ul className="grid gap-2">
                    {col.map((o) => (
                      <li key={o.id} className="rounded-lg border-hair bg-card p-3 text-[13px]" data-testid="opportunity-card">
                        <div className="flex items-start gap-2"><span className="min-w-0 flex-1 font-medium">{o.title}</span><Button size="icon-xs" variant="ghost" aria-label={`Edit ${o.title}`} onClick={() => setDialog({ kind: "opportunity", item: o })}><Pencil /></Button></div>
                        <div className="mt-0.5 text-xs text-muted-foreground">{o.companyId ? companyName.get(o.companyId) : "No company"}{o.closeDate ? ` · closes ${shortDate(o.closeDate)}` : ""}</div>
                        <div className="mt-2 flex items-center gap-2"><span className="font-semibold tabular-nums">{money(o.valueCents, o.currency || "USD")}</span><Choice size="sm" className="ml-auto w-32" aria-label={`Stage of ${o.title}`} value={o.stageId} onChange={(v) => void moveTo(o, v)} options={stages.map((x) => ({ value: x.id, label: x.name }))} /></div>
                      </li>
                    ))}
                    {col.length === 0 && <li className="px-2 py-3 text-xs text-muted-foreground">Nothing in this stage.</li>}
                  </ul>
                </section>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="contacts" className="mt-4">
          <Panel title="Contacts" flush actions={<Button size="sm" onClick={add("contact")}><Plus /> New contact</Button>}>
            {(contacts.data?.items.length ?? 0) === 0 ? <EmptyState icon={<Contact />} title={search ? "No matching contacts" : "No contacts yet"} description="People you do business with." action={!search ? <Button onClick={add("contact")}><Plus /> New contact</Button> : undefined} /> : (
              <ul className="divide-y divide-border/60">{contacts.data!.items.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-4 py-2.5 text-[13px]" data-testid="contact-row">
                  <span className="min-w-0 flex-1"><span className="block font-medium">{c.name}</span><span className="block truncate text-xs text-muted-foreground">{[c.title, c.companyId ? companyName.get(c.companyId) : "", c.email].filter(Boolean).join(" · ")}</span></span>
                  <Button size="icon-sm" variant="ghost" aria-label={`Edit ${c.name}`} onClick={() => setDialog({ kind: "contact", item: c })}><Pencil /></Button>
                  <ConfirmButton size="icon-sm" variant="ghost" aria-label={`Delete ${c.name}`} title={`Delete ${c.name}?`} confirmLabel="Delete contact" destructive onConfirm={async () => { await api.deleteContact(c.id); reload(); }}><Trash2 /></ConfirmButton>
                </li>))}</ul>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="companies" className="mt-4">
          <Panel title="Companies" flush actions={<Button size="sm" onClick={add("company")}><Plus /> New company</Button>}>
            {(companies.data?.items.length ?? 0) === 0 ? <EmptyState icon={<Building2 />} title={search ? "No matching companies" : "No companies yet"} description="Organisations you work with." action={!search ? <Button onClick={add("company")}><Plus /> New company</Button> : undefined} /> : (
              <ul className="divide-y divide-border/60">{companies.data!.items.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-4 py-2.5 text-[13px]" data-testid="company-row">
                  <span className="min-w-0 flex-1"><span className="block font-medium">{c.name}</span><span className="block truncate text-xs text-muted-foreground">{[c.industry, c.domain].filter(Boolean).join(" · ")}</span></span>
                  <Button size="icon-sm" variant="ghost" aria-label={`Edit ${c.name}`} onClick={() => setDialog({ kind: "company", item: c })}><Pencil /></Button>
                  <ConfirmButton size="icon-sm" variant="ghost" aria-label={`Delete ${c.name}`} title={`Delete ${c.name}?`} description="Contacts and opportunities keep their data but lose the company link." confirmLabel="Delete company" destructive onConfirm={async () => { await api.deleteCompany(c.id); reload(); }}><Trash2 /></ConfirmButton>
                </li>))}</ul>
            )}
          </Panel>
        </TabsContent>
      </Tabs>
      <CompanyDialog open={dialog?.kind === "company"} onOpenChange={(o) => !o && setDialog(null)} company={dialog?.kind === "company" ? dialog.item : undefined} onSaved={reload} />
      <ContactDialog open={dialog?.kind === "contact"} onOpenChange={(o) => !o && setDialog(null)} contact={dialog?.kind === "contact" ? dialog.item : undefined} companies={allCompanies.data?.items ?? []} onSaved={reload} />
      <OpportunityDialog open={dialog?.kind === "opportunity"} onOpenChange={(o) => !o && setDialog(null)} opportunity={dialog?.kind === "opportunity" ? dialog.item : undefined} stages={stages} companies={allCompanies.data?.items ?? []} contacts={allContacts.data?.items ?? []} onSaved={reload} />
    </PageContainer>
  );
}
