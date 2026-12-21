import { expect, test } from 'vitest'
import { initials } from './initials'

test.each([
  ['Ana Silva', 'x@example.test', 'AS'],
  ['Ana Maria Silva', 'x@example.test', 'AS'],
  ['ana', 'x@example.test', 'A'],
  // as marcas à volta não contam: só letras e algarismos
  ['<b>QA</b> Tester', 'x@example.test', 'QT'],
  ['(Ana) "Silva"', 'x@example.test', 'AS'],
  ['Ana — Silva', 'x@example.test', 'AS'],
  ['Élio Ñúñez', 'x@example.test', 'ÉÑ'],
  // sem nome, ou um nome só com símbolos, do email
  [null, 'ana.silva@example.test', 'AS'],
  ['  ', 'ana@example.test', 'A'],
  ['<> ***', 'joao_costa@example.test', 'JC'],
  ['', '__@example.test', '?'],
])('initials(%j, %s) is %s', (name, email, expected) => {
  expect(initials(name, email)).toBe(expected)
})
