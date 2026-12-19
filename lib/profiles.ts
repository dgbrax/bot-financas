export const names = {
  douglas: 'Douglas',
  fernanda: 'Fernanda',
  all: 'Nossas contas',
}
export type Profile = keyof typeof names

export function readProfile(value?: string): Profile {
  return value === 'douglas' || value === 'fernanda' ? value : 'all'
}
