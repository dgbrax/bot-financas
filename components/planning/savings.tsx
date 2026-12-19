'use client'
import { useEffect, useState, useRef } from 'react'
import { PiggyBank, Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { getSavings, saveContribution } from '@/app/actions/savings'
import { savingsSummary, type Contribution } from '@/lib/savings'
import { names } from '@/lib/profiles'
import { formatBRL, formatMonthLabel, shiftMonth } from '@/lib/finance'
import { Button } from '@/components/ui/button'

export function Savings({
  month,
  setMonth,
}: {
  month: string
  setMonth: (month: string) => void
}) {
  const [rows, setRows] = useState<Contribution[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const sequence = useRef(0)
  const saving = useRef(false)
  async function refresh() {
    const request = ++sequence.current
    try {
      const data = await getSavings()
      if (sequence.current === request) {
        setRows(data)
        setError('')
      }
    } catch {
      if (sequence.current === request)
        setError('Não foi possível atualizar os aportes.')
    }
  }
  useEffect(() => {
    function sync() {
      if (!saving.current) void refresh()
    }
    sync()
    window.addEventListener('focus', sync)
    return () => {
      sequence.current++
      window.removeEventListener('focus', sync)
    }
  }, [])
  async function register(person: Contribution['person'], amount: number) {
    if (!rows || saving.current) return
    const current = rows.find((r) => r.month === month && r.person === person)
    if (current?.amount === amount) return
    if (
      current?.amount &&
      !window.confirm(
        (amount
          ? 'Alterar o aporte de ' +
            names[person] +
            ' para ' +
            formatBRL(amount)
          : 'Desfazer o aporte de ' + names[person]) +
          ' em ' +
          formatMonthLabel(month) +
          '?',
      )
    )
      return
    sequence.current++
    saving.current = true
    setBusy(true)
    setError('')
    try {
      const { saved } = await saveContribution({
        person,
        amount,
        month,
        revision: current?.revision ?? 0,
      })
      await refresh()
      if (!saved)
        setError(
          'Este aporte já foi alterado em outro dispositivo. Confira o valor atualizado.',
        )
    } catch {
      setError(
        'Não foi possível confirmar o aporte. Atualize antes de tentar novamente.',
      )
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  const { totals, total, byMonth } = savingsSummary(rows ?? [])
  const pair = byMonth.get(month) ?? { douglas: 0, fernanda: 0 }
  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 pt-7 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Nossas contas</h1>
        <div className="flex items-center gap-1 rounded-xl border bg-white p-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Mês anterior"
            disabled={busy || month <= '2000-01'}
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft />
          </Button>
          <span className="min-w-36 text-center text-sm font-medium">
            {formatMonthLabel(month)}
          </span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Próximo mês"
            disabled={busy || month >= '2099-12'}
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 text-sm text-destructive"
        >
          {error}
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void refresh()}
          >
            Atualizar
          </Button>
        </div>
      )}
      {!rows ? (
        !error && <p role="status">Carregando aportes…</p>
      ) : (
        <>
          <section
            className="rounded-3xl border bg-white p-6 sm:p-8"
            aria-live="polite"
          >
            <div className="flex flex-wrap items-center justify-between gap-5">
              <div>
                <div className="flex items-center gap-2 text-sm font-medium text-primary">
                  <PiggyBank size={21} />
                  Total guardado juntos
                </div>
                <p className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
                  {formatBRL(total)}
                </p>
              </div>
              <div className="rounded-2xl bg-muted px-5 py-3 text-primary">
                <p className="text-sm">Guardado em {formatMonthLabel(month)}</p>
                <strong className="text-xl">
                  {formatBRL(pair.douglas + pair.fernanda)}
                </strong>
              </div>
            </div>
            <div
              className="mt-7 flex h-3 overflow-hidden rounded-full bg-secondary"
              aria-hidden="true"
            >
              {total > 0 && (
                <>
                  <div
                    className="bg-primary"
                    style={{ width: (totals.douglas / total) * 100 + '%' }}
                  />
                  <div className="flex-1 bg-(--brand)" />
                </>
              )}
            </div>
            <div className="mt-3 flex flex-wrap justify-between gap-3">
              {(['douglas', 'fernanda'] as const).map((p) => (
                <div
                  key={p}
                  className="flex flex-wrap items-center gap-2 text-sm"
                >
                  <span
                    className={
                      'size-2.5 rounded-full ' +
                      (p === 'douglas' ? 'bg-primary' : 'bg-(--brand)')
                    }
                  />
                  {names[p]} <strong>{formatBRL(totals[p])}</strong>
                </div>
              ))}
            </div>
          </section>
          <div className="grid gap-4 sm:grid-cols-2">
            {(['douglas', 'fernanda'] as const).map((p) => (
              <section
                key={p}
                aria-label={names[p]}
                className="rounded-2xl border bg-white p-5"
              >
                <div className="mb-5 flex items-center justify-between gap-2">
                  <h2 className="font-semibold">{names[p]}</h2>
                  <span className="text-sm text-muted-foreground">
                    {pair[p]
                      ? 'Guardado · ' + formatBRL(pair[p])
                      : 'Sem aporte no mês'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[50, 100, 200].map((amount) => (
                    <button
                      key={amount}
                      disabled={busy}
                      aria-pressed={pair[p] === amount}
                      onClick={() => register(p, amount)}
                      className="flex min-h-12 items-center justify-center gap-1 rounded-xl border border-primary/30 text-sm font-semibold text-primary hover:bg-muted aria-pressed:bg-primary aria-pressed:text-white disabled:opacity-60"
                    >
                      {pair[p] === amount && <Check size={15} />}R$ {amount}
                    </button>
                  ))}
                </div>
                {pair[p] > 0 && (
                  <button
                    disabled={busy}
                    onClick={() => register(p, 0)}
                    className="mt-4 text-sm text-primary underline underline-offset-4"
                  >
                    Desfazer aporte
                  </button>
                )}
              </section>
            ))}
          </div>
          {busy && (
            <p role="status" className="text-sm text-primary">
              Salvando aporte…
            </p>
          )}
          <section className="rounded-2xl border bg-white p-4 sm:p-6">
            <h2 className="mb-4 font-semibold">Histórico mensal</h2>
            {byMonth.size === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhum aporte registrado.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs tabular-nums sm:text-sm">
                  <thead className="text-muted-foreground">
                    <tr>
                      <th className="text-left">Mês</th>
                      <th>Douglas</th>
                      <th>Fernanda</th>
                      <th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from(byMonth, ([key, v]) => (
                      <tr key={key} className="border-t">
                        <td className="py-4 text-left">
                          <button
                            disabled={busy}
                            className="text-primary hover:underline"
                            onClick={() => setMonth(key)}
                          >
                            {key.slice(5)}/{key.slice(0, 4)}
                          </button>
                        </td>
                        <td>{formatBRL(v.douglas)}</td>
                        <td>{formatBRL(v.fernanda)}</td>
                        <td className="font-semibold">
                          {formatBRL(v.douglas + v.fernanda)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  )
}
