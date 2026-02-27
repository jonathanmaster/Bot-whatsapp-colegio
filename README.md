# 🤖 Chatbot WhatsApp OVY — Colegio Padre Rafael García Herreros

Chatbot para WhatsApp que permite a los estudiantes consultar su información académica del portal OVY directamente desde WhatsApp, sin necesidad de ingresar al portal manualmente.

---

## ✅ Stack tecnológico (100% gratuito)

| Tecnología | Uso | Tier gratuito |
|---|---|---|
| Node.js 20 | Runtime del servidor | Open source |
| Express.js | Framework HTTP + Webhook | Open source |
| Playwright | Automatización portal OVY (SPA) | Open source |
| Twilio Sandbox WhatsApp | Canal de mensajería | Sandbox gratis |
| Groq API (LLaMA 3.1 70B) | NLP — lenguaje natural | 14,400 req/día gratis |
| Upstash Redis | Sesiones + caché + estados | 10,000 cmd/día gratis |
| Railway / Render | Hosting del servidor | Tier gratuito disponible |

---

## 📋 Funcionalidades del chatbot

El bot permite consultar todas las secciones del portal OVY disponibles para estudiantes:

| Comando / pregunta natural | Función |
|---|---|
| "¿Cuáles son mis notas?" | Ver calificaciones por período/materia |
| "Mi horario de clases" | Ver horario semanal |
| "Últimas noticias" | Noticias del colegio |
| "¿Tengo mensajes?" | Bandeja de mensajes internos |
| "Guías de matemáticas" | Guías enviadas por docentes |
| "¿Qué tengo hoy?" | Agenda diaria |
| "Recursos de biología" | Materiales de estudio |
| "Mi observador" | Anotaciones de comportamiento |
| "Mi boletín" | Boletines académicos |
| "Autoevaluaciones pendientes" | Estado de autoevaluaciones |
| "Mi perfil" | Datos del estudiante |
| "Paz y salvo" | Estado del paz y salvo |
| "Herramientas Google" | Links a Drive, Classroom, Gmail |

---

## 🚀 Configuración paso a paso

### 1. Clonar e instalar dependencias

```bash
git clone <url-del-repositorio>
cd chatbot-ovy-whatsapp
npm install
```

### 2. Instalar el navegador Chromium para Playwright

```bash
npx playwright install chromium
```

### 3. Obtener credenciales gratuitas

#### Groq API (LLaMA 3.1 70B — NLP)
1. Ir a https://console.groq.com
2. Crear cuenta gratuita
3. Ir a "API Keys" → "Create API Key"
4. Copiar el key (formato: `gsk_...`)

#### Upstash Redis (sesiones y caché)
1. Ir a https://upstash.com
2. Crear cuenta gratuita
3. "Create Database" → Región más cercana → "Create"
4. En la base de datos creada, ir a "REST API"
5. Copiar `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`

#### Twilio Sandbox WhatsApp
1. Ir a https://www.twilio.com y crear cuenta gratuita
2. En la consola ir a "Messaging" → "Try it out" → "Send a WhatsApp message"
3. Seguir las instrucciones para activar el Sandbox
4. Copiar `Account SID` y `Auth Token` desde https://console.twilio.com
5. El número de sandbox es `+14155238886`

### 4. Configurar variables de entorno

```bash
cp .env.example .env
```

Editar `.env` con las credenciales obtenidas:

```env
TWILIO_ACCOUNT_SID=ACxxxxxxxxxx
TWILIO_AUTH_TOKEN=xxxxxxxxxx
TWILIO_WHATSAPP_FROM=whatsapp:+14155238886
OVY_BASE_URL=https://colpadrerafaelgarciaherreros.edu.co/ovy
UPSTASH_REDIS_REST_URL=https://xxxxxx.upstash.io
UPSTASH_REDIS_REST_TOKEN=xxxxxxxxxx
GROQ_API_KEY=gsk_xxxxxxxxxx
SESSION_SECRET=<genera_uno_con_el_comando_de_abajo>
PORT=3000
NODE_ENV=development
SESSION_TTL_HOURS=8
```

Generar `SESSION_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 5. Correr en desarrollo

```bash
npm run dev
```

### 6. Exponer el webhook local con ngrok

En otra terminal:
```bash
ngrok http 3000
```

Copiar la URL HTTPS que ngrok muestra (e.g. `https://abc123.ngrok.io`)

### 7. Configurar el webhook en Twilio

1. Ir a https://console.twilio.com/us1/develop/sms/settings/whatsapp-sandbox
2. En "When a message comes in" pegar: `https://abc123.ngrok.io/webhook`
3. Método: `HTTP POST`
4. Guardar

### 8. Probar el bot

Desde WhatsApp, enviar un mensaje al número de sandbox de Twilio (`+14155238886`) con el código de activación que aparece en el dashboard de Twilio (e.g. `join example-word`). Luego escribe `hola`.

---

## 🐳 Despliegue con Docker

```bash
# Copiar y configurar variables de entorno
cp .env.example .env
# (editar .env con las credenciales)

# Construir e iniciar
docker-compose up -d

# Ver logs
docker-compose logs -f
```

---

## ☁️ Despliegue en Railway (recomendado)

1. Ir a https://railway.app y crear cuenta
2. "New Project" → "Deploy from GitHub repo"
3. Seleccionar este repositorio
4. En "Variables" agregar todas las variables del `.env`
5. Railway detecta automáticamente el `package.json` y despliega
6. Copiar la URL pública generada por Railway
7. Configurar esa URL como webhook en Twilio

---

## ☁️ Despliegue en Render (alternativa)

1. Ir a https://render.com y crear cuenta
2. "New" → "Web Service" → conectar repositorio
3. Build Command: `npm install && npx playwright install chromium`
4. Start Command: `npm start`
5. Agregar las variables de entorno
6. **Importante:** Render duerme el servicio tras 15 min de inactividad en el plan gratuito.
   - Solución: configurar un cron job externo (UptimeRobot gratuito) que llame a `/health` cada 10 minutos

---

## 🏗️ Estructura del proyecto

```
chatbot-ovy-whatsapp/
├── src/
│   ├── app.js                          # Entry point Express
│   ├── webhook/
│   │   └── whatsapp.handler.js         # Webhook Twilio + envío de mensajes
│   ├── auth/
│   │   ├── ovy.login.js                # Login en OVY con Playwright
│   │   └── session.manager.js          # Sesiones Redis + estado conversación
│   ├── scrapers/
│   │   ├── base.scraper.js             # Clase base con métodos comunes
│   │   ├── notas.scraper.js
│   │   ├── horario.scraper.js
│   │   ├── noticias.scraper.js
│   │   ├── mensajes.scraper.js
│   │   ├── guias.scraper.js
│   │   ├── agenda.scraper.js
│   │   ├── recursos.scraper.js
│   │   ├── observador.scraper.js
│   │   ├── boletines.scraper.js
│   │   ├── autoevaluacion.scraper.js
│   │   ├── perfil.scraper.js
│   │   └── paz-y-salvo.scraper.js
│   ├── nlp/
│   │   └── groq.intent.js              # NLP con Groq/LLaMA 3.1 70B
│   ├── conversation/
│   │   └── state.machine.js            # Máquina de estados de conversación
│   └── formatters/
│       └── whatsapp.formatter.js       # Formateo de respuestas para WhatsApp
├── config/
│   └── settings.js                     # Configuración centralizada
├── .env.example                         # Template de variables de entorno
├── .gitignore
├── Dockerfile
├── docker-compose.yml
├── package.json
└── README.md
```

---

## ⚙️ Ajuste de selectores CSS (IMPORTANTE)

Los scrapers usan selectores CSS para extraer datos del DOM del portal OVY. Dado que OVY es una SPA (Single Page Application), **los selectores exactos deben ajustarse** inspeccionando el portal real:

1. Inicia sesión en https://colpadrerafaelgarciaherreros.edu.co/ovy/login
2. Navega a cada sección (Notas, Horario, etc.)
3. Abre DevTools (F12) → Inspector
4. Identifica los selectores CSS de los elementos de datos
5. Actualiza los `possibleSelectors` en cada archivo `src/scrapers/*.scraper.js`

Ejemplo en `notas.scraper.js`:
```javascript
const possibleContainers = [
  '.notas-container',     // ← Ajustar con el selector real de OVY
  '[class*="notas"]',
  'table.calificaciones', // ← Si la tabla tiene esta clase
];
```

---

## 🔒 Seguridad

- Las contraseñas de estudiantes **nunca se almacenan** ni persisten
- Solo se guarda el `storageState` del navegador (cookies de sesión), encriptado con AES-256
- Las sesiones expiran automáticamente cada 8 horas
- Validación de firma HMAC de Twilio en producción
- Rate limiting: máximo 5 consultas al portal OVY por estudiante por minuto

---

## 🐛 Resolución de problemas comunes

| Problema | Solución |
|---|---|
| `Error: browserType.launch: Executable doesn't exist` | Ejecutar `npx playwright install chromium` |
| `UPSTASH_REDIS_REST_URL not configured` | Verificar variables en `.env` |
| El bot no responde | Verificar que ngrok esté corriendo y la URL en Twilio sea correcta |
| Selectores CSS no funcionan | Inspeccionar el DOM del portal OVY y actualizar los selectores |
| Error 403 en webhook | Verificar que `TWILIO_AUTH_TOKEN` sea correcto (en producción) |
| Sesión expira rápido | Aumentar `SESSION_TTL_HOURS` en `.env` |

---

## 📊 Límites de uso (tier gratuito)

| Servicio | Límite gratuito | Estimación de uso |
|---|---|---|
| Groq API | 14,400 req/día | ~500 estudiantes activos/día |
| Upstash Redis | 10,000 cmd/día | ~200 consultas al portal/día |
| Twilio Sandbox | Solo números verificados | Solo para desarrollo/pruebas |
| Railway | 500 horas/mes | Suficiente para operación continua |

> Para producción real con todos los estudiantes del colegio, considerar activar la **Meta WhatsApp Business API** (1,000 conversaciones/mes gratis).

---

## 📝 Licencia

MIT — Colegio Padre Rafael García Herreros
