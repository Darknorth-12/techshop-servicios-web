# Diseño de los servicios web – TechShop

**Evidencia:** GA7-220501096-AA5-EV03 — Diseño y desarrollo de servicios web (proyecto)
**Tecnología:** Node.js + Express (API REST con respuestas JSON)

## 1. Análisis: ¿qué servicios necesita TechShop?

TechShop es una aplicación de venta de productos electrónicos. Los módulos
del proyecto (Java/JDBC, Servlets/JSP, Android y front-end web) gestionan el
catálogo; para que todos consuman los mismos datos se necesita un backend con
tres grupos de servicios:

| Grupo | Necesidad del negocio | Usuarios |
|---|---|---|
| Autenticación | Que cada persona se registre, inicie sesión y se identifique | Todos |
| Productos | Mantener el catálogo (admin) y consultarlo (todos) | Admin y público |
| Pedidos | Que un cliente compre y que el admin gestione la entrega | Cliente y admin |

## 2. Decisiones de diseño

| Decisión | Justificación |
|---|---|
| API REST con JSON | Cualquier cliente (web, Android, Postman) puede consumirla |
| Recursos en plural y verbos HTTP | `GET/POST /api/productos`, `PUT/DELETE /api/productos/{id}`: la URL nombra el recurso y el método indica la acción |
| Tokens JWT con vigencia de 2 horas | El servidor no guarda sesiones; cada petición lleva su credencial firmada |
| Dos roles (cliente y admin) | El catálogo solo lo modifica el admin; el cliente solo compra |
| El admin no se crea por la API | Evita que alguien se auto-asigne el rol; se crea desde el servidor (`npm run crear-admin`) |
| Contraseñas con bcrypt | Nunca se guarda la contraseña, solo su hash con sal |
| Mismo error para usuario inexistente y contraseña errónea | No revela qué usuarios existen |
| El servidor calcula precios y totales | Nunca confía en precios enviados por el cliente |
| El pedido guarda copia de nombre y precio | Un cambio posterior en el catálogo no altera pedidos ya hechos |
| Pedido de otra persona → 404 (no 403) | No revela que el pedido existe |
| Validar todo antes de modificar | Si falta stock en un producto, no se descuenta ninguno |
| Arquitectura por capas | Rutas → controlador → servicio → repositorio, igual que los módulos Java del proyecto |
| Base de datos SQLite | Base de datos relacional con tablas, llaves primarias y foráneas, en un solo archivo (`data/techshop.db`): se instala con `npm install` y no hay que encender un servidor aparte para la demo. Solo cambió la capa de repositorios; rutas, servicios y pruebas siguen iguales |

## 3. Arquitectura

```
Cliente (app web / app Android / Postman)
        │  HTTP + JSON  (+ Authorization: Bearer <token>)
        ▼
  app.js ─ configuración, documentación (/api/docs) y manejo central de errores
        │
        ├─ routes/            ─ qué URL y método llegan a qué controlador
        │    └─ middlewares/  ─ autenticar (token) y exigirRol (permisos)
        ├─ controllers/       ─ leen la petición, validan y arman la respuesta
        ├─ services/          ─ reglas de negocio (stock, estados, bcrypt)
        └─ repositories/      ─ consultas SQL a la base de datos
               └─ db/          ─ conexión y esquema (tablas) de SQLite → data/techshop.db
```

## 4. Modelo de datos

Base de datos **SQLite** con cuatro tablas. El script que las crea está en
[`src/db/esquema.sql`](../src/db/esquema.sql) y se ejecuta solo al arrancar el
servidor (crea lo que falte, nunca borra datos).

```mermaid
erDiagram
    USUARIOS ||--o{ PEDIDOS : "hace"
    PEDIDOS ||--|{ DETALLE_PEDIDO : "contiene"
    PRODUCTOS ||..o{ DETALLE_PEDIDO : "se copia en"

    USUARIOS {
        INTEGER id PK
        TEXT usuario UK "sin distinguir mayúsculas"
        TEXT contrasena_hash "bcrypt"
        TEXT rol "cliente | admin"
        TEXT fecha_registro
    }
    PRODUCTOS {
        INTEGER id PK
        TEXT nombre
        TEXT descripcion
        REAL precio "mayor a 0"
        INTEGER stock "0 o más"
    }
    PEDIDOS {
        INTEGER id PK
        INTEGER usuario_id FK
        REAL total
        TEXT estado "pendiente | enviado | entregado | cancelado"
        TEXT fecha_creacion
    }
    DETALLE_PEDIDO {
        INTEGER id PK
        INTEGER pedido_id FK
        INTEGER producto_id
        TEXT nombre_producto "copia"
        REAL precio_unitario "copia"
        INTEGER cantidad "mayor a 0"
        REAL subtotal
    }
```

- Un **usuario** hace muchos **pedidos**; cada pedido tiene una o más líneas en **detalle_pedido**.
- `detalle_pedido.producto_id` **no** tiene llave foránea a propósito: el nombre y el
  precio se copian al comprar, y el producto se puede eliminar del catálogo sin
  dañar los pedidos ya hechos (línea punteada en el diagrama).
- Las reglas de los datos también están en la base: `CHECK` para rol, estado,
  precio, stock y cantidad; `UNIQUE` para el nombre de usuario; las llaves
  foráneas se activan con `PRAGMA foreign_keys = ON`.
- El pedido y su detalle se guardan en una **transacción**: o se guarda todo o nada.
- Los datos de la versión anterior (archivos JSON) se pasan a la base con
  `npm run migrar-datos`.

## 5. Flujo de un pedido

```
POST /api/pedidos (cliente con token)
   │
   ├─ ¿Datos válidos? ───────────── no ─► 400
   ├─ ¿Existen todos los productos? ─ no ─► 400
   ├─ ¿Hay stock de todos? ───────── no ─► 409 (no se descuenta nada)
   │
   ▼
Descuenta stock → guarda el pedido (estado: pendiente, precios del catálogo) → 201

Después:
   Cliente ─ cancela (si está pendiente) ─► stock devuelto, estado: cancelado
   Admin ─── pendiente → enviado → entregado   (o cancelado desde pendiente)
```

## 6. Seguridad aplicada

- Contraseñas con hash bcrypt; las respuestas nunca incluyen el hash.
- Tokens JWT firmados; se rechazan los inventados, de otra clave, vencidos o mal formados.
- Control de acceso por rol y por dueño del recurso.
- El rol de un usuario nuevo no se puede elegir desde la API (evita escalar privilegios).
- Validación estricta de entradas (tipos, longitudes, rangos, caracteres) y de ids en la URL.
- Límite de 10 KB en el cuerpo de las peticiones.
- Errores inesperados sin detalles internos para el cliente.
- En producción la clave del token es obligatoria (`JWT_SECRET`).

## 7. Alcance y mejoras futuras

Cubre los servicios necesarios para el flujo principal de TechShop. Para un
sistema en producción se recomienda: límite de intentos de login (rate
limiting), HTTPS, renovación de tokens (refresh token), hacer el descuento de
stock y la creación del pedido en una sola transacción (hoy el pedido y su
detalle sí se guardan juntos, pero el stock se descuenta en un paso aparte), un
motor de base de datos de servidor como MySQL si la tienda crece a varios
equipos, pagos y categorías de productos.
