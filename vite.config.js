import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // En desarrollo, /api va al backend de Express: el navegador ve un solo origen (sin CORS y con la cookie de sesión)
  server: {
    proxy: { '/api': 'http://localhost:3000' },
  },
})
