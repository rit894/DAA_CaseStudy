// Messages between the game tab and an Algorithm Lab tab. Only public information travels:
// the clues both players can see, whose turn it is, and a proposed port.
export const ASSIST_CHANNEL = 'beam-duel-assist'
export const clueKey = clues => clues.map(c => `${c.port}:${c.outcome}`).join(',')

// Why the game must refuse a proposed beam, or null when it may be offered to the player.
export function refusal(request, game) {
  if (!game.demo || request.match !== game.match) return 'That recommendation belongs to another match.'
  if (game.mode === 'guess') return 'A private guess is in progress.'
  if (game.mode !== 'play') return 'The match is over.'
  if (request.clues !== game.clues) return 'The clues have changed, so that recommendation is out of date.'
  if (!game.availablePorts.includes(request.port)) return `${request.port} cannot be fired.`
  return null
}
