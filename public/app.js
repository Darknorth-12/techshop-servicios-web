/* Cliente web de TechShop: usa los servicios de la API (/api/...) desde el navegador. */
(() => {
  const $ = (id) => document.getElementById(id);
  const estado = {
    token: null, usuario: null, modo: 'ingresar', pagina: 1, limite: 8, total: 0,
    buscar: '', productos: [], carrito: [], vista: 'catalogo',
  };

  // ---------- Utilidades ----------
  const guardar = (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
  const leer = (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } };
  const borrar = (k) => { try { sessionStorage.removeItem(k); } catch (e) { /* nada */ } };
  const dinero = (n) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n);
  const fecha = (iso) => new Date(iso).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

  const el = (tag, props = {}, ...hijos) => {
    const nodo = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (k === 'class') nodo.className = v;
      else if (k === 'text') nodo.textContent = v;
      else if (k.startsWith('on')) nodo.addEventListener(k.slice(2), v);
      else nodo.setAttribute(k, v);
    });
    hijos.flat().forEach((h) => { if (h !== null && h !== undefined) nodo.append(h); });
    return nodo;
  };

  let temporizador;
  const avisar = (mensaje, tipo = 'ok') => {
    const a = $('aviso');
    a.textContent = mensaje;
    a.className = `aviso ${tipo}`;
    a.hidden = false;
    clearTimeout(temporizador);
    temporizador = setTimeout(() => { a.hidden = true; }, 5000);
  };

  async function api(ruta, { metodo = 'GET', cuerpo } = {}) {
    const opciones = { method: metodo, headers: {} };
    if (cuerpo !== undefined) {
      opciones.headers['Content-Type'] = 'application/json';
      opciones.body = JSON.stringify(cuerpo);
    }
    if (estado.token) opciones.headers.Authorization = `Bearer ${estado.token}`;
    let respuesta;
    try {
      respuesta = await fetch(`/api${ruta}`, opciones);
    } catch (e) {
      throw new Error('No se pudo conectar con el servidor');
    }
    let datos = {};
    try { datos = await respuesta.json(); } catch (e) { /* respuesta sin cuerpo */ }
    if (!respuesta.ok) {
      if (respuesta.status === 401 && estado.token) {
        cerrarSesion();
        throw new Error('Tu sesión venció. Inicia sesión de nuevo.');
      }
      const detalle = datos.errores && datos.errores.length ? ` (${datos.errores.join('; ')})` : '';
      throw new Error((datos.mensaje || 'Error en la solicitud') + detalle);
    }
    return datos;
  }

  const intentar = async (fn) => {
    try { await fn(); } catch (e) { avisar(e.message, 'error'); }
  };

  // ---------- Sesión ----------
  function pintarSesion() {
    const dentro = Boolean(estado.token);
    $('menu').hidden = !dentro;
    $('sesion').hidden = !dentro;
    if (dentro) {
      $('nombreUsuario').textContent = `${estado.usuario.usuario} (${estado.usuario.rol})`;
      document.querySelectorAll('.solo-admin').forEach((b) => { b.hidden = estado.usuario.rol !== 'admin'; });
    }
  }

  function iniciarSesion(token, usuario) {
    estado.token = token;
    estado.usuario = usuario;
    guardar('token', token);
    guardar('usuario', JSON.stringify(usuario));
    pintarSesion();
    mostrar('catalogo');
  }

  function cerrarSesion() {
    estado.token = null;
    estado.usuario = null;
    estado.carrito = [];
    borrar('token');
    borrar('usuario');
    $('usuario').value = '';
    $('contrasena').value = '';
    cambiarModo('ingresar');
    pintarSesion();
    pintarContador();
    mostrar('acceso');
  }

  function cambiarModo(modo) {
    estado.modo = modo;
    $('tabIngresar').classList.toggle('activa', modo === 'ingresar');
    $('tabRegistro').classList.toggle('activa', modo === 'registro');
    $('btnAcceso').textContent = modo === 'ingresar' ? 'Ingresar' : 'Crear cuenta';
    $('ayudaRegistro').hidden = modo === 'ingresar';
    $('contrasena').setAttribute('autocomplete', modo === 'ingresar' ? 'current-password' : 'new-password');
  }

  async function enviarAcceso(ev) {
    ev.preventDefault();
    const usuario = $('usuario').value.trim();
    const contrasena = $('contrasena').value;
    if (!usuario || !contrasena) { avisar('Escribe usuario y contraseña', 'error'); return; }
    await intentar(async () => {
      if (estado.modo === 'registro') {
        await api('/registro', { metodo: 'POST', cuerpo: { usuario, contrasena } });
        avisar('Cuenta creada. Iniciando sesión…');
      }
      const r = await api('/login', { metodo: 'POST', cuerpo: { usuario, contrasena } });
      $('contrasena').value = '';
      iniciarSesion(r.token, r.usuario);
      if (estado.modo === 'ingresar') avisar(`Bienvenido, ${r.usuario.usuario}`);
    });
  }

  // ---------- Navegación ----------
  function mostrar(vista) {
    estado.vista = vista;
    document.querySelectorAll('.vista').forEach((s) => { s.hidden = s.id !== `vista-${vista}`; });
    document.querySelectorAll('#menu button').forEach((b) => b.classList.toggle('activa', b.dataset.vista === vista));
    if (vista === 'catalogo') intentar(cargarCatalogo);
    if (vista === 'carrito') pintarCarrito();
    if (vista === 'pedidos') intentar(cargarPedidos);
    if (vista === 'adminProductos') intentar(cargarAdminProductos);
    if (vista === 'adminPedidos') intentar(cargarPedidosAdmin);
  }

  // ---------- Catálogo ----------
  async function cargarCatalogo() {
    const q = new URLSearchParams({ pagina: estado.pagina, limite: estado.limite });
    if (estado.buscar) q.set('buscar', estado.buscar);
    const r = await api(`/productos?${q}`);
    estado.productos = r.productos;
    estado.total = r.total;
    const cont = $('productos');
    cont.replaceChildren();
    if (r.productos.length === 0) cont.append(el('p', { class: 'vacio', text: 'No se encontraron productos.' }));
    r.productos.forEach((p) => {
      const claseStock = p.stock === 0 ? 'agotado' : (p.stock <= 5 ? 'bajo' : '');
      const textoStock = p.stock === 0 ? 'Agotado' : `Disponibles: ${p.stock}`;
      cont.append(el('article', { class: 'tarjeta producto' },
        el('div', { class: 'icono', text: p.nombre.charAt(0).toUpperCase() }),
        el('h3', { text: p.nombre }),
        el('p', { text: p.descripcion || 'Sin descripción' }),
        el('div', { class: 'precio', text: dinero(p.precio) }),
        el('div', { class: `stock ${claseStock}`, text: textoStock }),
        el('button', {
          text: 'Agregar al carrito', ...(p.stock === 0 ? { disabled: 'true' } : {}), onclick: () => agregar(p),
        })));
    });
    const paginas = Math.max(1, Math.ceil(r.total / estado.limite));
    $('infoPagina').textContent = `Página ${estado.pagina} de ${paginas} · ${r.total} producto(s)`;
    $('btnAnterior').disabled = estado.pagina <= 1;
    $('btnSiguiente').disabled = estado.pagina >= paginas;
  }

  // ---------- Carrito ----------
  const pintarContador = () => {
    $('contadorCarrito').textContent = estado.carrito.reduce((s, i) => s + i.cantidad, 0);
  };

  function agregar(p) {
    const existente = estado.carrito.find((i) => i.producto.id === p.id);
    const actual = existente ? existente.cantidad : 0;
    if (actual + 1 > p.stock) { avisar(`Solo hay ${p.stock} unidad(es) de ${p.nombre}`, 'error'); return; }
    if (existente) existente.cantidad += 1; else estado.carrito.push({ producto: p, cantidad: 1 });
    pintarContador();
    avisar(`${p.nombre} agregado al carrito`);
  }

  function pintarCarrito() {
    const cont = $('carrito');
    cont.replaceChildren();
    if (estado.carrito.length === 0) {
      cont.append(el('p', { class: 'vacio', text: 'Tu carrito está vacío. Agrega productos desde el catálogo.' }));
      return;
    }
    const cuerpo = el('tbody');
    let total = 0;
    estado.carrito.forEach((item, idx) => {
      const subtotal = item.producto.precio * item.cantidad;
      total += subtotal;
      const entrada = el('input', {
        type: 'number', min: '1', max: String(Math.min(100, item.producto.stock)), value: String(item.cantidad), 'aria-label': `Cantidad de ${item.producto.nombre}`,
      });
      entrada.addEventListener('change', () => {
        const n = Math.floor(Number(entrada.value));
        if (!(n >= 1) || n > item.producto.stock || n > 100) { avisar('Cantidad no válida (revisa el stock)', 'error'); entrada.value = item.cantidad; return; }
        item.cantidad = n; pintarContador(); pintarCarrito();
      });
      cuerpo.append(el('tr', {},
        el('td', { text: item.producto.nombre }),
        el('td', { text: dinero(item.producto.precio) }),
        el('td', {}, entrada),
        el('td', { text: dinero(subtotal) }),
        el('td', {}, el('button', { class: 'sec', text: 'Quitar', onclick: () => { estado.carrito.splice(idx, 1); pintarContador(); pintarCarrito(); } }))));
    });
    cont.append(
      el('table', { class: 'tabla' },
        el('thead', {}, el('tr', {}, ['Producto', 'Precio', 'Cantidad', 'Subtotal', ''].map((t) => el('th', { text: t })))),
        cuerpo),
      el('div', { class: 'total', text: `Total: ${dinero(total)}` }),
      el('div', { class: 'fila', style: 'justify-content:flex-end;margin-top:14px' },
        el('button', { class: 'sec', text: 'Vaciar carrito', onclick: () => { estado.carrito = []; pintarContador(); pintarCarrito(); } }),
        el('button', { text: 'Confirmar pedido', onclick: confirmarPedido })));
  }

  async function confirmarPedido() {
    await intentar(async () => {
      const items = estado.carrito.map((i) => ({ productoId: i.producto.id, cantidad: i.cantidad }));
      const r = await api('/pedidos', { metodo: 'POST', cuerpo: { items } });
      estado.carrito = [];
      pintarContador();
      avisar(`Pedido #${r.pedido.id} creado por ${dinero(r.pedido.total)}`);
      mostrar('pedidos');
    });
  }

  // ---------- Pedidos ----------
  function tarjetaPedido(p, admin) {
    const acciones = el('div', { class: 'fila' });
    if (p.estado === 'pendiente') {
      acciones.append(el('button', {
        class: 'peligro', text: 'Cancelar pedido', onclick: () => intentar(async () => { await api(`/pedidos/${p.id}/cancelar`, { metodo: 'PATCH' }); avisar(`Pedido #${p.id} cancelado`); mostrar(estado.vista); }),
      }));
    }
    if (admin) {
      const siguiente = { pendiente: 'enviado', enviado: 'entregado' }[p.estado];
      if (siguiente) {
        acciones.append(el('button', {
          text: `Marcar como ${siguiente}`, onclick: () => intentar(async () => { await api(`/pedidos/${p.id}/estado`, { metodo: 'PATCH', cuerpo: { estado: siguiente } }); avisar(`Pedido #${p.id}: ${siguiente}`); mostrar(estado.vista); }),
        }));
      }
    }
    return el('article', { class: 'tarjeta pedido' },
      el('header', {},
        el('strong', { text: `Pedido #${p.id}${admin ? ` · usuario ${p.usuarioId}` : ''}` }),
        el('span', { class: `estado ${p.estado}`, text: p.estado }),
        el('span', { text: fecha(p.fechaCreacion) })),
      el('ul', {}, p.items.map((i) => el('li', { text: `${i.cantidad} × ${i.nombre} — ${dinero(i.subtotal)}` }))),
      el('strong', { text: `Total: ${dinero(p.total)}` }),
      acciones.children.length ? acciones : null);
  }

  async function listarPedidos(contenedor, admin, filtro) {
    const q = filtro ? `?estado=${encodeURIComponent(filtro)}` : '';
    const r = await api(`/pedidos${q}`);
    const cont = $(contenedor);
    cont.replaceChildren();
    if (r.pedidos.length === 0) cont.append(el('p', { class: 'vacio', text: 'No hay pedidos para mostrar.' }));
    r.pedidos.slice().reverse().forEach((p) => cont.append(tarjetaPedido(p, admin)));
  }

  const cargarPedidos = () => listarPedidos('listaPedidos', false);
  const cargarPedidosAdmin = () => listarPedidos('listaPedidosAdmin', true, $('filtroEstado').value);

  // ---------- Admin: productos ----------
  function limpiarFormProducto() {
    ['prodId', 'prodNombre', 'prodDescripcion', 'prodPrecio', 'prodStock'].forEach((id) => { $(id).value = ''; });
    $('tituloFormProducto').textContent = 'Nuevo producto';
    $('btnCancelarEdicion').hidden = true;
  }

  async function cargarAdminProductos() {
    const r = await api('/productos?limite=50');
    const cuerpo = $('tablaProductos');
    cuerpo.replaceChildren();
    r.productos.forEach((p) => {
      cuerpo.append(el('tr', {},
        el('td', { text: String(p.id) }),
        el('td', { text: p.nombre }),
        el('td', { text: dinero(p.precio) }),
        el('td', { text: String(p.stock) }),
        el('td', {}, el('div', { class: 'fila' },
          el('button', {
            class: 'sec', text: 'Editar', onclick: () => {
              $('prodId').value = p.id; $('prodNombre').value = p.nombre; $('prodDescripcion').value = p.descripcion || '';
              $('prodPrecio').value = p.precio; $('prodStock').value = p.stock;
              $('tituloFormProducto').textContent = `Editar producto #${p.id}`;
              $('btnCancelarEdicion').hidden = false;
              window.scrollTo({ top: 0, behavior: 'smooth' });
            },
          }),
          el('button', {
            class: 'peligro', text: 'Eliminar', onclick: () => {
              if (!window.confirm(`¿Eliminar "${p.nombre}"?`)) return;
              intentar(async () => { await api(`/productos/${p.id}`, { metodo: 'DELETE' }); avisar('Producto eliminado'); cargarAdminProductos(); });
            },
          })))));
    });
  }

  async function guardarProducto(ev) {
    ev.preventDefault();
    const id = $('prodId').value;
    const cuerpo = {
      nombre: $('prodNombre').value.trim(),
      precio: Number($('prodPrecio').value),
      stock: Number($('prodStock').value),
    };
    const descripcion = $('prodDescripcion').value.trim();
    if (descripcion) cuerpo.descripcion = descripcion;
    await intentar(async () => {
      if (id) await api(`/productos/${id}`, { metodo: 'PUT', cuerpo });
      else await api('/productos', { metodo: 'POST', cuerpo });
      avisar(id ? 'Producto actualizado' : 'Producto creado');
      limpiarFormProducto();
      await cargarAdminProductos();
    });
  }

  // ---------- Arranque ----------
  function iniciar() {
    $('tabIngresar').addEventListener('click', () => cambiarModo('ingresar'));
    $('tabRegistro').addEventListener('click', () => cambiarModo('registro'));
    $('formAcceso').addEventListener('submit', enviarAcceso);
    $('btnSalir').addEventListener('click', () => { cerrarSesion(); avisar('Sesión cerrada'); });
    document.querySelectorAll('#menu button').forEach((b) => b.addEventListener('click', () => mostrar(b.dataset.vista)));
    let espera;
    $('buscar').addEventListener('input', (e) => {
      clearTimeout(espera);
      espera = setTimeout(() => { estado.buscar = e.target.value.trim(); estado.pagina = 1; intentar(cargarCatalogo); }, 300);
    });
    $('btnAnterior').addEventListener('click', () => { estado.pagina -= 1; intentar(cargarCatalogo); });
    $('btnSiguiente').addEventListener('click', () => { estado.pagina += 1; intentar(cargarCatalogo); });
    $('formProducto').addEventListener('submit', guardarProducto);
    $('btnCancelarEdicion').addEventListener('click', limpiarFormProducto);
    $('filtroEstado').addEventListener('change', () => intentar(cargarPedidosAdmin));

    const token = leer('token');
    const usuario = leer('usuario');
    if (token && usuario) {
      try { iniciarSesion(token, JSON.parse(usuario)); return; } catch (e) { borrar('token'); }
    }
    mostrar('acceso');
  }

  iniciar();
})();
