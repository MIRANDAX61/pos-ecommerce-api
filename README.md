# POS & E-commerce API

API REST para un sistema de punto de venta (POS) y comercio electrónico. Permite administrar usuarios, catálogo, inventario, caja, ventas presenciales, carritos, direcciones y pedidos provenientes de la web o de redes sociales.

## Tecnologías

- **NestJS 12** y **TypeScript** para la API REST.
- **PostgreSQL** alojado en **Neon**.
- **Prisma ORM 7** para el acceso a datos y las migraciones.
- **JWT**, Passport y guards por roles para autenticación y autorización.
- **class-validator** y **class-transformer** para validar y transformar solicitudes.
- **Joi** para validar variables de entorno.
- **Swagger / OpenAPI** para explorar y probar los endpoints.
- **MockPay** para procesar pagos del checkout web.
- **pnpm**, **Vitest** y **Oxlint** para gestión de dependencias, pruebas y análisis estático.

## Funcionalidades

- Registro e inicio de sesión de clientes con JWT.
- Administración de categorías y productos.
- Catálogo público y consulta interna de productos.
- Control de inventario y registro de movimientos.
- Apertura, consulta, cierre y conciliación de sesiones de caja.
- Registro e historial de ventas POS.
- Carrito de compras y administración de direcciones del cliente.
- Checkout web con generación de intención de pago en MockPay.
- Recepción y verificación de notificaciones de MockPay mediante webhook.
- Registro de pedidos SOCIAL por un administrador y confirmación manual del pago.
- Seguimiento de estados logísticos de pedidos.

## Arquitectura del proyecto

```text
src/
├── addresses/       # Direcciones de entrega
├── auth/            # Registro, login, JWT y roles
├── cart/            # Carrito del cliente
├── cash-sessions/   # Sesiones de caja
├── categories/      # Categorías
├── config/          # Validación de variables de entorno
├── health/          # Health check
├── inventory/       # Movimientos de inventario
├── mockpay/         # Cliente de integración con MockPay
├── orders/          # Checkout web y pedidos SOCIAL
├── prisma/          # PrismaService y módulo de base de datos
├── products/        # Catálogo y productos
├── sales/           # Ventas POS
└── webhooks/        # Webhooks de proveedores de pago

prisma/
├── migrations/      # Historial de migraciones
├── schema.prisma    # Modelo de datos
└── seed.ts          # Datos iniciales de usuarios

docs/
├── der-pos-ecommerce.dbml  # Modelo ER en DBML
└── ERD.md                  # Diagrama ER en Mermaid
```

## Requisitos previos

- Node.js compatible con NestJS 12 y Prisma 7.
- pnpm.
- Una base de datos PostgreSQL, por ejemplo Neon.
- Credenciales de MockPay para las operaciones de checkout web.

## Configuración local

1. Clona el repositorio e instala las dependencias:

   ```bash
   git clone https://github.com/MIRANDAX61/pos-ecommerce-api.git
   cd pos-ecommerce-api
   pnpm install --frozen-lockfile
   ```

2. Copia `.env.example` como `.env` y completa los valores con tus credenciales locales. En PowerShell:

   ```powershell
   Copy-Item .env.example .env
   ```

3. Genera Prisma Client:

   ```bash
   pnpm exec prisma generate --config ./prisma7.config.ts
   ```

4. Aplica las migraciones existentes a la base de datos configurada:

   ```bash
   pnpm exec prisma migrate deploy --config ./prisma7.config.ts
   ```

5. Opcionalmente, carga los usuarios iniciales. Antes, completa las nueve variables `SEED_*` descritas en la sección de entorno:

   ```bash
   pnpm exec prisma db seed --config ./prisma7.config.ts
   ```

6. Inicia la API en modo desarrollo:

   ```bash
   pnpm start:dev
   ```

La API local escucha en `http://localhost:3000` por defecto.

## Variables de entorno

| Variable | Obligatoria para la API | Uso |
|---|---:|---|
| `NODE_ENV` | No | Entorno: `development`, `production` o `test`. Por defecto `development`. |
| `PORT` | No | Puerto HTTP. Por defecto `3000`; Render proporciona su propio valor. |
| `DATABASE_URL` | Sí | Conexión PostgreSQL utilizada por Prisma CLI y por el script de seed. |
| `APP_DATABASE_URL` | Sí | Conexión PostgreSQL utilizada por la API en tiempo de ejecución mediante `PrismaNeon`. |
| `JWT_SECRET` | Sí | Secreto de firma JWT; debe tener al menos 32 caracteres. |
| `MOCKPAY_SECRET_KEY` | Sí | Clave privada usada al crear intenciones de pago. |
| `MOCKPAY_PUBLIC_KEY` | Sí | Clave pública usada para verificar que una transacción pertenece al comercio. |

El archivo `prisma7.config.ts` usa `DATABASE_URL`. `PrismaService` usa `APP_DATABASE_URL`. Configura ambas con las cadenas de conexión correctas de Neon para el entorno correspondiente.

El seed requiere además estas variables; solo son necesarias cuando se ejecuta `prisma db seed`:

- `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`
- `SEED_CASHIER_NAME`, `SEED_CASHIER_EMAIL`, `SEED_CASHIER_PASSWORD`
- `SEED_CUSTOMER_NAME`, `SEED_CUSTOMER_EMAIL`, `SEED_CUSTOMER_PASSWORD`

**Nunca subas `.env`, contraseñas, tokens ni claves reales al repositorio.** El `.gitignore` excluye los archivos `.env` y permite versionar únicamente `.env.example`.

## Prisma y migraciones

El proyecto utiliza un archivo de configuración llamado `prisma7.config.ts` (nombre personalizado). Por eso, los comandos de Prisma deben indicar `--config ./prisma7.config.ts`.

Comandos frecuentes:

```bash
# Generar Prisma Client
pnpm exec prisma generate --config ./prisma7.config.ts

# Revisar el estado de las migraciones
pnpm exec prisma migrate status --config ./prisma7.config.ts

# Aplicar migraciones pendientes (entornos existentes / producción)
pnpm exec prisma migrate deploy --config ./prisma7.config.ts

# Crear y aplicar una migración durante el desarrollo
pnpm exec prisma migrate dev --name nombre_de_la_migracion --config ./prisma7.config.ts

# Después de modificar el esquema, generar el cliente explícitamente
pnpm exec prisma generate --config ./prisma7.config.ts
```

No utilices `migrate reset` en una base de datos con información que debas conservar. `migrate deploy` aplica migraciones pendientes; no crea una migración nueva ni genera Prisma Client automáticamente.

## Scripts disponibles

| Comando | Descripción |
|---|---|
| `pnpm start:dev` | Ejecuta NestJS en modo watch. |
| `pnpm build` | Compila la aplicación. |
| `pnpm start:prod` | Ejecuta el código compilado en `dist`. |
| `pnpm test` | Ejecuta las pruebas con Vitest. |
| `pnpm run test:e2e` | Ejecuta las pruebas E2E. |
| `pnpm run test:cov` | Ejecuta las pruebas con cobertura. |
| `pnpm lint` | Ejecuta Oxlint sobre `src/` y `test/`. |
| `pnpm format` | Formatea archivos TypeScript de `src/` y `test/`. |

La suite automatizada versionada actualmente es reducida: incluye la prueba E2E base de `GET /` y la prueba del controlador inicial. No debe interpretarse como cobertura automatizada completa de todos los módulos. Los flujos de checkout, MockPay y pedidos SOCIAL también deben validarse en un entorno de pruebas controlado mediante Swagger.

## Swagger y health check

Con la API en ejecución:

- **Swagger UI:** `http://localhost:3000/api`
- **Health check:** `http://localhost:3000/healthz`

El `ValidationPipe` global aplica `whitelist`, `forbidNonWhitelisted` y `transform` para validar los DTOs y rechazar propiedades no declaradas.

## Endpoints

Los endpoints protegidos requieren `Authorization: Bearer <JWT>`. Los permisos indicados corresponden a los guards y decoradores de los controladores.

| Módulo | Método | Ruta | Acceso |
|---|---|---|---|
| Authentication | `POST` | `/auth/register` | Público |
| Authentication | `POST` | `/auth/login` | Público |
| Authentication | `GET` | `/auth/profile` | JWT |
| Categories | `GET` | `/categories` | Público |
| Categories | `GET` | `/categories/:id` | Público |
| Categories | `POST` | `/categories` | ADMIN |
| Categories | `PATCH` | `/categories/:id` | ADMIN |
| Categories | `DELETE` | `/categories/:id` | ADMIN |
| Products | `GET` | `/products/catalog` | Público |
| Products | `GET` | `/products/catalog/:id` | Público |
| Products | `GET` | `/products` | ADMIN, CASHIER |
| Products | `GET` | `/products/:id` | ADMIN, CASHIER |
| Products | `POST` | `/products` | ADMIN |
| Products | `PATCH` | `/products/:id` | ADMIN |
| Products | `DELETE` | `/products/:id` | ADMIN |
| Inventory | `POST` | `/inventory/movements` | ADMIN |
| Inventory | `GET` | `/inventory/products/:productId/movements` | ADMIN |
| Cash Sessions | `POST` | `/cash-sessions` | ADMIN, CASHIER |
| Cash Sessions | `GET` | `/cash-sessions/me/open` | ADMIN, CASHIER |
| Cash Sessions | `GET` | `/cash-sessions/:id` | ADMIN, CASHIER (sesión propia) |
| Cash Sessions | `PATCH` | `/cash-sessions/:id/close` | ADMIN, CASHIER (sesión propia) |
| Sales | `POST` | `/sales` | ADMIN, CASHIER |
| Sales | `GET` | `/sales` | ADMIN, CASHIER |
| Sales | `GET` | `/sales/:id` | ADMIN, CASHIER (según reglas del servicio) |
| Cart | `GET` | `/cart` | CUSTOMER |
| Cart | `POST` | `/cart/items` | CUSTOMER |
| Cart | `PATCH` | `/cart/items/:itemId` | CUSTOMER |
| Cart | `DELETE` | `/cart/items/:itemId` | CUSTOMER |
| Addresses | `POST` | `/addresses` | CUSTOMER |
| Addresses | `GET` | `/addresses` | CUSTOMER |
| Addresses | `GET` | `/addresses/:id` | CUSTOMER |
| Addresses | `PATCH` | `/addresses/:id` | CUSTOMER |
| Addresses | `DELETE` | `/addresses/:id` | CUSTOMER |
| Orders | `POST` | `/orders/checkout` | CUSTOMER |
| Orders | `POST` | `/orders/social` | ADMIN |
| Orders | `PATCH` | `/orders/:id/social-payment` | ADMIN |
| Orders | `GET` | `/orders` | CUSTOMER (propios), ADMIN (todos) |
| Orders | `GET` | `/orders/:id` | CUSTOMER (propio), ADMIN |
| Orders | `PATCH` | `/orders/:id/status` | ADMIN |
| Webhooks | `POST` | `/webhooks/mockpay` | Público (proveedor de pago) |
| Health | `GET` | `/healthz` | Público |

### Flujo de pedidos WEB

1. El cliente administra sus direcciones y su carrito.
2. `POST /orders/checkout` valida dirección, carrito, productos, cantidades y stock; calcula importes desde la base de datos y crea el pedido y pago en estado `PENDING`.
3. La API solicita una intención de pago a MockPay y devuelve la URL de checkout.
4. MockPay notifica el resultado a `POST /webhooks/mockpay`.
5. El servidor consulta la transacción con MockPay y comprueba su estado, comercio, pedido, importe y moneda antes de procesarla.
6. En caso de aprobación, el pedido pasa a `PAID` y el inventario se descuenta dentro de una transacción.

### Flujo de pedidos SOCIAL

1. Un administrador crea el pedido mediante `POST /orders/social`, proporcionando datos del cliente y productos. Los precios y el total se calculan desde la base de datos.
2. El pedido queda en `PENDING` y se registra un pago manual pendiente (`MANUAL_CASH`, `MANUAL_BANK_TRANSFER` o `MANUAL_QR`).
3. El administrador confirma el pago mediante `PATCH /orders/:id/social-payment`.
4. La API verifica que el pedido sea SOCIAL y que tanto el pedido como el pago sigan `PENDING`. En una transacción, descuenta stock, registra los movimientos, aprueba el pago, cambia el pedido a `PAID` y guarda el historial.
5. Una confirmación repetida se rechaza con `409 Conflict`, evitando un segundo descuento.

La confirmación SOCIAL es manual: el endpoint registra la decisión del administrador. No verifica automáticamente depósitos ni transferencias bancarias.

### Estados logísticos

El endpoint `PATCH /orders/:id/status` permite al administrador avanzar el pedido de `PAID` a `IN_DELIVERY` y de `IN_DELIVERY` a `DELIVERED`, registrando cada cambio en el historial.

## Despliegue en Render

El repositorio no incluye un `render.yaml`; la configuración del servicio se administra desde el panel de Render. Como referencia, los comandos de despliegue para el proyecto son:

**Build Command**

```bash
pnpm install --frozen-lockfile && pnpm exec prisma generate --config ./prisma7.config.ts && pnpm build
```

**Start Command**

```bash
pnpm start:prod
```

**Migraciones de producción**

```bash
pnpm exec prisma migrate deploy --config ./prisma7.config.ts
```

Ejecuta las migraciones como paso previo o separado del despliegue, según las opciones disponibles en tu servicio Render. Verifica que `DATABASE_URL`, `APP_DATABASE_URL`, `JWT_SECRET`, `MOCKPAY_SECRET_KEY` y `MOCKPAY_PUBLIC_KEY` estén configuradas en el entorno de producción. Configura el health check path como `/healthz` si tu servicio usa health checks.

## Modelo de datos

- Esquema fuente: [`prisma/schema.prisma`](prisma/schema.prisma).
- Modelo editable DBML: [`docs/der-pos-ecommerce.dbml`](docs/der-pos-ecommerce.dbml).
- Diagrama ER renderizable en GitHub: [`docs/ERD.md`](docs/ERD.md).

El DBML y el diagrama se deben mantener sincronizados con `schema.prisma` cuando cambien modelos, campos, enums o relaciones.

## Seguridad y operación

- No publiques secretos ni archivos `.env`.
- Usa roles ADMIN, CASHIER y CUSTOMER de acuerdo con las responsabilidades de cada endpoint.
- Mantén las claves de MockPay únicamente en variables de entorno.
- Las pruebas que creen pedidos o confirmen pagos deben realizarse con datos de prueba y en una base de datos controlada: confirmar un pago SOCIAL descuenta inventario.
- No ejecutes comandos destructivos de Prisma contra la base de datos de producción.

## Referencias

- [Documentación de NestJS](https://docs.nestjs.com/)
- [Documentación de Prisma ORM 7](https://www.prisma.io/docs/orm/v7)
- [Prisma Migrate deploy](https://www.prisma.io/docs/cli/v7/migrate/deploy)
- [Prisma Client generate](https://www.prisma.io/docs/cli/v7/generate)
- [Neon](https://neon.tech/docs)
