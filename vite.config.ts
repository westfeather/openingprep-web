import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    // Forward API calls to the Python backend during development.
    proxy: { '/api': 'http://localhost:8000' },
  },
})
