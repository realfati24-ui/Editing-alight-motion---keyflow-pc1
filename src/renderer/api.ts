import type { JaydenAPI } from '../shared/types'
declare global { interface Window { jayden: JaydenAPI } }
export const api = (): JaydenAPI => window.jayden
