'use client'

import { DashboardHeader } from '@/components/dashboard/header'
import { names, type Profile } from '@/lib/profiles'
import { SortableAccounts, SortableAccount } from './sortable'
import { Check, X } from 'lucide-react'
import { useRef, useMemo, useState } from 'react'
import {
  ArrowDownRight,
  CreditCard,
  Landmark,
  Plus,
  Save,
  Wallet,
} from 'lucide-react'
import {
  forecast,
  monthlyAmount,
  monthDistance,
  remainingCommitment,
  simulatePayoff,
  type Debt,
  type DebtKind,
} from '@/lib/debts'
import { type Plan } from '@/lib/planning'
import { formatBRL, formatMonthLabel, shiftMonth } from '@/lib/finance'
import { parseAmount, toCents } from '@/lib/money'
import { savePlan } from '@/app/actions/planning'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const kinds: Record<DebtKind, string> = {
  interest: 'Empréstimo com juros',
  installment: 'Parcelamento',
  fixed: 'Conta fixa',
  card: 'Fatura de cartão',
}
const money = (cents: number) => formatBRL(cents / 100)
const rawMoney = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')
const moneyField = (data: FormData, key: string) => {
  const amount = parseAmount(String(data.get(key) ?? ''))
  if (amount === null || amount > 1_000_000_000)
    throw new Error('Informe um valor válido, por exemplo 380,10.')
  return toCents(amount)
}

export function PlanningDashboard({
  initialProfile,
  initial,
  initialRevision,
  available,
}: {
  initialProfile: Profile
  initial: Plan | null
  initialRevision: number
  available: boolean
}) {
  const [plan, setPlan] = useState<Plan>(
    initial ?? { debts: [], incomes: { douglas: 0, fernanda: 0 } },
  )
  const [revision, setRevision] = useState(initialRevision)
  const [person, setPerson] = useState<Profile>(initialProfile)
  const [month, setMonth] = useState('2027-01')
  const [dirty, setDirty] = useState(false)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState<Debt | 'new' | null>(null)
  const [kind, setKind] = useState<DebtKind>('installment')
  const simulator = useRef<HTMLDialogElement>(null)
  const [payment, setPayment] = useState('')
  const [simulationId, setSimulationId] = useState('')
  const selected = useMemo(
    () => plan.debts.filter((d) => person === 'all' || d.person === person),
    [plan, person],
  )
  const total = selected.reduce((s, d) => s + monthlyAmount(d, month), 0)
  const visible = selected.filter(
    (d) => d.kind !== 'card' || d.referenceMonth === month,
  )
  const paid = selected
    .filter((d) => d.paidMonths?.includes(month))
    .reduce((sum, d) => sum + monthlyAmount(d, month), 0)
  const cards = selected
    .filter((d) => d.kind === 'card')
    .reduce((s, d) => s + monthlyAmount(d, month), 0)
  const commitment = selected.reduce(
    (s, d) =>
      s +
      remainingCommitment(d, month) -
      ((d.kind === 'card' || d.kind === 'installment') &&
      d.paidMonths?.includes(month)
        ? monthlyAmount(d, month)
        : 0),
    0,
  )
  const partial =
    person === 'all' && (!plan.incomes.douglas || !plan.incomes.fernanda)
  const income = partial
    ? 0
    : person === 'all'
      ? plan.incomes.douglas + plan.incomes.fernanda
      : plan.incomes[person]
  const projection = forecast(selected, month)
  const interestDebts = selected.filter(
    (d) => d.kind === 'interest' && monthDistance(d.referenceMonth, month) >= 0,
  )
  const simulationDebt =
    interestDebts.find((d) => d.id === simulationId) ?? interestDebts[0]
  const baseInterest = simulationDebt ? monthlyAmount(simulationDebt, month) : 0
  const parsed = payment.trim() ? parseAmount(payment) : baseInterest / 100
  const monthlyPayment =
    parsed !== null && parsed <= 1_000_000_000 ? toCents(parsed) : null
  const result =
    simulationDebt && monthlyPayment !== null && monthlyPayment >= baseInterest
      ? simulatePayoff(
          simulationDebt.principalCents!,
          simulationDebt.rateBps!,
          monthlyPayment,
        )
      : null
  const scenario = result?.paidOff
    ? projection.map((p, i) => ({
        ...p,
        amountCents:
          p.amountCents - baseInterest + (result.rows[i]?.payment ?? 0),
      }))
    : projection
  const unknownCards = projection[0].hasUnspecifiedCards

  function change(next: Plan) {
    setPlan(next)
    setDirty(true)
    setNotice('')
  }
  function quickChange(debts: Debt[]) {
    const next = { ...plan, debts }
    change(next)
    if (!dirty && available) void persist(next)
    else setNotice('Use Salvar planejamento para confirmar as alterações.')
  }
  function togglePaid(item: Debt) {
    const months = item.paidMonths ?? []
    const paidMonths = months.includes(month)
      ? months.filter((m) => m !== month)
      : [...months, month]
    quickChange(
      plan.debts.map((d) => (d.id === item.id ? { ...d, paidMonths } : d)),
    )
  }
  async function persist(next: Plan) {
    setPending(true)
    setNotice('')
    try {
      const response = await savePlan(next, revision)
      if (response.error) setNotice(response.error)
      else {
        setRevision(response.revision!)
        setDirty(false)
        setNotice('Planejamento salvo na sua conta.')
      }
    } catch {
      setNotice(
        'Falha de conexão. Mantenha esta página aberta e tente salvar novamente.',
      )
    } finally {
      setPending(false)
    }
  }
  function openEditor(debt?: Debt) {
    setEditing(debt ?? 'new')
    setKind(debt?.kind ?? 'installment')
    setNotice('')
  }
  function submitDebt(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      const data = new FormData(event.currentTarget)
      const debt: Debt = {
        id: editing && editing !== 'new' ? editing.id : crypto.randomUUID(),
        person: String(data.get('person')),
        name: String(data.get('name')).trim(),
        kind,
        amountCents: kind === 'interest' ? 0 : moneyField(data, 'amount'),
        referenceMonth: String(data.get('referenceMonth')),
      }
      if (!debt.name || debt.name.length > 100)
        throw new Error('Informe um nome com até 100 caracteres.')
      if (kind === 'installment') {
        debt.remaining = Number(data.get('remaining'))
        if (
          !Number.isInteger(debt.remaining) ||
          debt.remaining < 1 ||
          debt.remaining > 600
        )
          throw new Error('Informe de 1 a 600 parcelas restantes.')
      }
      if (kind === 'interest') {
        debt.principalCents = moneyField(data, 'principal')
        const rate = parseAmount(String(data.get('rate')))
        if (debt.principalCents <= 0 || rate === null || rate > 100)
          throw new Error('Confira o saldo e a taxa mensal (0 a 100%).')
        debt.rateBps = Math.round(rate * 100)
        debt.amountCents = Math.round(
          (debt.principalCents * debt.rateBps) / 10000,
        )
      }
      change({
        ...plan,
        debts: editor
          ? plan.debts.map((d) =>
              d.id === debt.id ? { ...debt, paidMonths: d.paidMonths } : d,
            )
          : [...plan.debts, debt],
      })
      setEditing(null)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Confira os campos.')
    }
  }
  const editor = editing && editing !== 'new' ? editing : null

  return (
    <div className="min-h-dvh bg-[#f5f7f5] pb-16">
      <DashboardHeader
        profile={person}
        onSimulate={() => simulator.current?.showModal()}
        dirty={dirty}
        onSelect={(value) => {
          setPerson(value)
          setPayment('')
          setSimulationId('')
        }}
      />
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 pt-6">
        <h1 className="text-xl font-semibold tracking-tight">
          {person === 'all' ? names.all : 'Contas de ' + names[person]}
        </h1>
        <Button
          onClick={() => persist(plan)}
          disabled={!dirty || pending || !available}
        >
          <Save size={15} />
          {pending ? 'Salvando…' : dirty ? 'Salvar planejamento' : 'Tudo salvo'}
        </Button>
      </div>
      <main
        inert={pending}
        className="mx-auto flex max-w-6xl flex-col gap-7 px-5 pt-7"
      >
        {!available && (
          <p
            role="alert"
            className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm"
          >
            Prévia: o armazenamento do planejamento ainda não foi ativado. As
            alterações nesta tela não serão mantidas após sair.
          </p>
        )}
        {!revision && (
          <p className="text-sm text-muted-foreground">
            Cadastre as primeiras contas para começar. O planejamento é privado
            e vinculado ao login atual.
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <label className="flex items-center gap-3 text-sm">
            Mês de referência
            <Input
              aria-label="Mês de referência"
              type="month"
              min="2000-01"
              max="2099-12"
              value={month}
              onChange={(e) => {
                if (/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value))
                  setMonth(e.target.value)
              }}
              className="w-40 bg-white"
            />
          </label>
        </div>
        {notice && (
          <p role="status" className="rounded-xl border bg-white p-4 text-sm">
            {notice}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: 'Compromissos do mês',
              value: total,
              icon: Wallet,
              text: unknownCards
                ? 'Parcial · faltam faturas'
                : 'Contas informadas para este mês',
            },
            {
              label: 'Faturas de cartões',
              value: unknownCards && !cards ? null : cards,
              icon: CreditCard,
              text: unknownCards
                ? 'Faltam faturas para este mês'
                : 'Incluídas no compromisso do mês',
            },
            {
              label: 'Obrigações futuras',
              value: commitment,
              icon: Landmark,
              text: 'Parcelas e faturas em aberto + principal',
            },
            {
              label:
                income > 0 ? 'Saldo após compromissos' : 'Renda não informada',
              value: income > 0 ? income - total : null,
              icon: ArrowDownRight,
              text:
                income > 0
                  ? 'Não inclui despesas não cadastradas'
                  : 'Informe a renda para calcular a sobra',
            },
          ].map((c) => (
            <section key={c.label} className="rounded-2xl border bg-white p-5">
              <div className="mb-4 flex items-center justify-between text-sm text-muted-foreground">
                {c.label}
                <c.icon size={17} />
              </div>
              <p
                className={`text-2xl font-semibold tracking-tight ${c.value !== null && c.value < 0 ? 'text-destructive' : ''}`}
              >
                {c.value === null ? '—' : money(c.value)}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">{c.text}</p>
            </section>
          ))}
        </div>
        <div className="min-w-0">
          <section className="rounded-2xl border bg-white p-5">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold">
                  Contas de {person === 'all' ? 'vocês' : names[person]}
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatMonthLabel(month)} · Segure e arraste para reordenar.
                </p>
              </div>
              <Button variant="outline" onClick={() => openEditor()}>
                <Plus size={15} /> Nova conta
              </Button>
            </div>
            <div className="mb-3 rounded-xl bg-muted px-4 py-3 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <span>
                  Pago <strong className="text-primary">{money(paid)}</strong>
                </span>
                <span>
                  Falta pagar <strong>{money(total - paid)}</strong>
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded bg-primary/15">
                <div
                  className="h-full rounded bg-primary transition-all"
                  style={{ width: total ? (paid / total) * 100 + '%' : '0%' }}
                />
              </div>
            </div>
            <div className="divide-y">
              <SortableAccounts
                items={visible}
                onOrder={(ordered) => {
                  const ids = new Set(visible.map((d) => d.id))
                  let index = 0
                  quickChange(
                    plan.debts.map((d) =>
                      ids.has(d.id) ? ordered[index++] : d,
                    ),
                  )
                }}
              >
                {visible.length === 0 && (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    Nenhuma conta cadastrada nesta visão.
                  </p>
                )}
                {visible.map((d) => {
                  const isPaid = d.paidMonths?.includes(month) ?? false
                  const due = monthlyAmount(d, month)
                  const elapsed = monthDistance(d.referenceMonth, month)
                  const remaining = Math.max(
                    0,
                    (d.remaining ?? 0) -
                      Math.max(0, elapsed) -
                      (isPaid && due > 0 ? 1 : 0),
                  )
                  return (
                    <SortableAccount key={d.id} item={d}>
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{d.name}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {person === 'all'
                            ? `${names[d.person as 'douglas' | 'fernanda']} · `
                            : ''}
                          {kinds[d.kind]}
                          {d.kind === 'installment'
                            ? ` · ${elapsed < 0 ? 'Começa em ' + formatMonthLabel(d.referenceMonth) : remaining ? remaining + (remaining === 1 ? ' parcela restante' : ' parcelas restantes') + ' · até ' + formatMonthLabel(shiftMonth(d.referenceMonth, d.remaining! - 1)) : isPaid ? 'Última parcela paga' : 'Fim previsto das parcelas'}`
                            : ''}
                          {d.kind === 'card'
                            ? ` · ${formatMonthLabel(d.referenceMonth)}`
                            : ''}
                        </p>
                        {d.kind === 'interest' && (
                          <p className="mt-1 text-xs text-amber-700">
                            Saldo devedor {money(d.principalCents!)} ·{' '}
                            {d.rateBps! / 100}% a.m. · pagamento só de juros
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-2 text-right sm:flex-row sm:items-center sm:gap-6">
                        <p className="text-sm font-semibold tabular-nums">
                          {d.kind === 'card' && elapsed > 0
                            ? 'Não informado'
                            : money(monthlyAmount(d, month))}
                        </p>
                        {due > 0 && (
                          <button
                            aria-pressed={isPaid}
                            title={
                              isPaid ? 'Desfazer pagamento' : 'Marcar como pago'
                            }
                            onClick={() => togglePaid(d)}
                            className="flex min-h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium text-primary hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-white"
                          >
                            {isPaid ? (
                              <Check size={15} />
                            ) : (
                              <span className="size-3.5 rounded-full border border-current" />
                            )}{' '}
                            Pago
                          </button>
                        )}
                        <button
                          className="mt-1 text-xs text-primary underline underline-offset-2"
                          onClick={() => openEditor(d)}
                        >
                          Editar
                        </button>
                      </div>
                    </SortableAccount>
                  )
                })}
              </SortableAccounts>
            </div>
            <p className="mt-4 border-t pt-4 text-xs leading-relaxed text-muted-foreground">
              Para incluir outra fatura, selecione o mês e use “Nova conta”.
              Clique em Pago novamente para desfazer. A marcação vale só para o
              mês selecionado e não altera o extrato. Nos empréstimos com juros,
              cobre apenas os juros. As parcelas dos meses anteriores seguem a
              projeção. Obrigações futuras somam parcelas contratadas, principal
              dos empréstimos e faturas informadas; não são uma cotação de
              quitação antecipada.
            </p>
          </section>
          <dialog
            ref={simulator}
            aria-label="Simulador de quitação"
            onClick={(e) => {
              if (e.target === e.currentTarget) simulator.current?.close()
            }}
            className="fixed inset-0 m-auto max-h-[90dvh] w-[min(94vw,34rem)] rounded-2xl bg-[#143d2c] text-white shadow-xl backdrop:bg-black/50"
          >
            <div className="p-6">
              <button
                className="float-right rounded-lg p-2 hover:bg-white/15"
                aria-label="Fechar simulador"
                onClick={() => simulator.current?.close()}
              >
                <X size={20} />
              </button>
              <p className="text-xs font-medium uppercase tracking-widest text-emerald-200">
                Simulador de quitação
              </p>
              <h2 className="mt-3 text-xl font-semibold">
                Quando termina o empréstimo?
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-emerald-100">
                Pagar apenas os juros mantém o saldo devedor. Simule um
                pagamento mensal maior para amortizar o principal.
              </p>
              {simulationDebt ? (
                <>
                  <label className="mt-5 block text-sm">
                    Empréstimo
                    <select
                      aria-label="Empréstimo da simulação"
                      value={simulationDebt.id}
                      onChange={(e) => {
                        setSimulationId(e.target.value)
                        setPayment('')
                      }}
                      className="mt-2 w-full rounded-lg border border-white/20 bg-[#143d2c] p-2"
                    >
                      {interestDebts.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="mt-4 block text-sm">
                    Quanto quer pagar por mês no total (R$)?
                    <Input
                      inputMode="decimal"
                      placeholder={rawMoney(baseInterest)}
                      value={payment}
                      onChange={(e) => setPayment(e.target.value)}
                      className="mt-2 border-white/30 bg-white text-foreground"
                    />
                  </label>
                  <p className="mt-3 text-xs text-emerald-100">
                    Em branco, o pagamento cobre apenas os juros de{' '}
                    {money(baseInterest)}. Para reduzir a dívida, inclua os
                    juros no valor informado.
                  </p>
                  {payment && (
                    <button
                      type="button"
                      onClick={() => setPayment('')}
                      className="mt-3 text-sm underline underline-offset-4"
                    >
                      Voltar a pagar só os juros
                    </button>
                  )}
                  {result ? (
                    <div className="mt-5 rounded-xl bg-white/10 p-4">
                      <p className="text-xs text-emerald-100">
                        Pagamento total por mês
                      </p>
                      <p className="mt-1 text-2xl font-semibold">
                        {money(monthlyPayment!)}
                      </p>
                      {result.nonAmortizing ? (
                        <p className="mt-3 text-sm">
                          Sem amortização, não há previsão de quitação. O
                          principal continua em{' '}
                          {money(simulationDebt.principalCents!)} ao pagar
                          apenas os juros.
                        </p>
                      ) : result.paidOff ? (
                        <>
                          <p className="mt-4 text-lg font-semibold">
                            Quitação em {result.rows.length}{' '}
                            {result.rows.length === 1 ? 'mês' : 'meses'}
                          </p>
                          <p className="mt-1 text-sm text-emerald-100">
                            Último pagamento em{' '}
                            {formatMonthLabel(
                              shiftMonth(month, result.rows.length - 1),
                            )}
                          </p>
                          <p className="mt-3 text-sm">
                            No primeiro mês, {money(result.rows[0].interest)} de
                            juros e {money(result.rows[0].amortization)} de
                            amortização. Saldo após pagar:{' '}
                            {money(result.rows[0].closing)}.<br />
                            Juros totais: {money(result.totalInterest)}
                            <br />
                            Total pago:{' '}
                            {money(
                              simulationDebt.principalCents! +
                                result.totalInterest,
                            )}
                          </p>
                        </>
                      ) : (
                        <p className="mt-3 text-sm">
                          Não quitado no horizonte de 600 meses.
                        </p>
                      )}
                    </div>
                  ) : (
                    <p role="alert" className="mt-4 text-sm">
                      {monthlyPayment === null
                        ? 'Informe um valor válido.'
                        : 'Esse valor não cobre os juros mensais de ' +
                          money(baseInterest) +
                          '.'}
                    </p>
                  )}
                  {result?.paidOff && (
                    <details className="mt-4 text-sm">
                      <summary className="cursor-pointer">
                        Ver juros e saldo mês a mês
                      </summary>
                      <div className="max-h-72 overflow-auto">
                        <table className="mt-3 w-full text-right text-xs tabular-nums">
                          <thead>
                            <tr>
                              <th>Mês</th>
                              <th>Juros</th>
                              <th>Pago</th>
                              <th>Saldo</th>
                            </tr>
                          </thead>
                          <tbody>
                            {result.rows.map((r) => (
                              <tr key={r.month}>
                                <td className="py-2">
                                  {shiftMonth(month, r.month - 1)
                                    .split('-')
                                    .reverse()
                                    .join('/')}
                                </td>
                                <td>{money(r.interest)}</td>
                                <td>{money(r.payment)}</td>
                                <td>{money(r.closing)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </details>
                  )}
                  <p className="mt-4 text-xs leading-relaxed text-emerald-100">
                    Hipótese: juros mensais sobre o saldo antes do pagamento,
                    sem multas ou novas taxas, com amortização aceita pelo
                    credor. Simular não registra pagamento nem reduz o saldo
                    cadastrado.
                  </p>
                </>
              ) : (
                <p className="mt-6 rounded-xl bg-white/10 p-4 text-sm">
                  Cadastre um empréstimo com saldo devedor e taxa mensal para
                  simular.
                </p>
              )}
            </div>
          </dialog>
        </div>
        <section className="rounded-2xl border bg-white p-5">
          <h2 className="font-semibold">Como os compromissos evoluem</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Próximos 12 meses ·{' '}
            {result?.paidOff
              ? 'com o pagamento simulado de ' +
                money(monthlyPayment!) +
                ' por mês até a quitação. Os totais no topo continuam com os valores cadastrados.'
              : 'com os valores cadastrados'}
          </p>
          <div className="mt-6 grid grid-cols-3 items-end gap-3 sm:grid-cols-6 lg:grid-cols-12">
            {scenario.map((p) => (
              <div key={p.month} className="flex flex-col items-center gap-2">
                <p className="text-[10px] text-muted-foreground">
                  {money(p.amountCents)}
                </p>
                <div className="flex h-32 w-full items-end rounded bg-muted">
                  <div
                    className="w-full rounded bg-primary/80"
                    style={{
                      height: `${Math.max(2, (p.amountCents / Math.max(1, ...scenario.map((x) => x.amountCents))) * 100)}%`,
                    }}
                  />
                </div>
                <p className="text-[10px] text-muted-foreground">
                  {p.month.slice(5)}/{p.month.slice(2, 4)}
                  {p.hasUnspecifiedCards ? '*' : ''}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-5 text-xs text-muted-foreground">
            * Faturas não informadas ficam fora da projeção. Um valor menor
            nesses meses não significa que os cartões estarão quitados. As
            contas fixas continuam até serem editadas.
          </p>
        </section>
        <section className="rounded-2xl border bg-white p-5">
          <h2 className="font-semibold">Renda mensal de referência</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Usada para calcular a sobra estimada. Não cria receitas no extrato.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              try {
                const data = new FormData(e.currentTarget)
                change({
                  ...plan,
                  incomes: {
                    douglas: moneyField(data, 'douglas'),
                    fernanda: moneyField(data, 'fernanda'),
                  },
                })
                setNotice(
                  'Renda atualizada na tela. Salve o planejamento para manter a alteração.',
                )
              } catch {
                setNotice('Informe rendas válidas.')
              }
            }}
            className="mt-4 flex flex-wrap items-end gap-4"
          >
            {(['fernanda', 'douglas'] as const).map((p) => (
              <label key={p} className="text-sm">
                {names[p]} (R$)
                <Input
                  name={p}
                  defaultValue={rawMoney(plan.incomes[p])}
                  inputMode="decimal"
                  className="mt-2"
                  required
                />
              </label>
            ))}
            <Button variant="outline" type="submit">
              Atualizar renda
            </Button>
          </form>
        </section>
        {dirty && (
          <p className="text-center text-sm text-muted-foreground">
            Você tem alterações não salvas. Use “Salvar planejamento” no topo.
          </p>
        )}
      </main>
      {editing && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-black/40 p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="debt-editor-title"
        >
          <div className="mx-auto my-8 max-w-lg rounded-2xl bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 id="debt-editor-title" className="text-lg font-semibold">
                {editor ? 'Editar conta' : 'Nova conta'}
              </h2>
              <Button variant="ghost" onClick={() => setEditing(null)}>
                Fechar
              </Button>
            </div>
            <form onSubmit={submitDebt} className="mt-5 flex flex-col gap-4">
              <label className="text-sm">
                Pessoa
                <select
                  name="person"
                  defaultValue={
                    editor?.person ?? (person === 'all' ? 'fernanda' : person)
                  }
                  className="mt-2 w-full rounded-lg border p-2"
                >
                  <option value="fernanda">Fernanda</option>
                  <option value="douglas">Douglas</option>
                </select>
              </label>
              <label className="text-sm">
                Nome
                <Input
                  name="name"
                  defaultValue={editor?.name}
                  maxLength={100}
                  required
                  className="mt-2"
                />
              </label>
              <label className="text-sm">
                Tipo
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as DebtKind)}
                  className="mt-2 w-full rounded-lg border p-2"
                >
                  {Object.entries(kinds).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                {kind === 'card'
                  ? 'Mês da fatura'
                  : 'Primeiro mês das parcelas / início'}
                <Input
                  name="referenceMonth"
                  type="month"
                  min="2000-01"
                  max="2100-12"
                  defaultValue={editor?.referenceMonth ?? month}
                  required
                  className="mt-2"
                />
              </label>
              {kind !== 'interest' && (
                <label className="text-sm">
                  {kind === 'card' ? 'Valor da fatura' : 'Valor mensal'} (R$)
                  <Input
                    name="amount"
                    inputMode="decimal"
                    defaultValue={editor ? rawMoney(editor.amountCents) : ''}
                    required
                    className="mt-2"
                  />
                </label>
              )}
              {kind === 'installment' && (
                <label className="text-sm">
                  Parcelas restantes, incluindo o primeiro mês
                  <Input
                    name="remaining"
                    type="number"
                    min="1"
                    max="600"
                    defaultValue={editor?.remaining}
                    required
                    className="mt-2"
                  />
                </label>
              )}
              {kind === 'interest' && (
                <>
                  <label className="text-sm">
                    Saldo devedor atual (R$)
                    <Input
                      name="principal"
                      inputMode="decimal"
                      defaultValue={
                        editor?.principalCents
                          ? rawMoney(editor.principalCents)
                          : ''
                      }
                      required
                      className="mt-2"
                    />
                  </label>
                  <label className="text-sm">
                    Juros por mês (%)
                    <Input
                      name="rate"
                      inputMode="decimal"
                      defaultValue={
                        editor?.rateBps !== undefined
                          ? rawMoney(editor.rateBps)
                          : ''
                      }
                      required
                      className="mt-2"
                    />
                  </label>
                </>
              )}
              {notice && (
                <p role="alert" className="text-sm text-destructive">
                  {notice}
                </p>
              )}
              <Button type="submit">Aplicar à tela</Button>
              {editor && (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => {
                    if (
                      window.confirm(
                        'Remover esta conta do planejamento? O histórico do extrato será preservado.',
                      )
                    ) {
                      change({
                        ...plan,
                        debts: plan.debts.filter((d) => d.id !== editor.id),
                      })
                      setEditing(null)
                    }
                  }}
                >
                  Remover do planejamento
                </Button>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
