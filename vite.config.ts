import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: '/apexlab-f1-simulator/',
  plugins: [react()],
})
