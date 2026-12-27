// Una diferencia negativa no son horas en revisión: los registros van por delante.
export function pendingSyncHours(minuteApproved: number, registeredApproved: number, tolerance = 0.02): number {
  const difference = Math.round((minuteApproved - registeredApproved) * 10000) / 10000;
  return difference > tolerance ? difference : 0;
}
