function required(name: string, value: string | undefined) {
  if (!value) throw new Error(`${name} não foi definida. Suba a cópia com ./scripts/subir.sh`)
  return value
}

// Sem valor padrão de propósito: um endereço fixo aqui faria este front falar com a API de outra cópia.
export const API_URL = required('VITE_API_URL', import.meta.env.VITE_API_URL)
