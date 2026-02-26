// Claves de almacenamiento para mantener datos y tema entre recargas.
const STORAGE_KEY_CONTACTS = "agenda_gt_contactos";
const STORAGE_KEY_THEME = "agenda_gt_tema";

// Referencias a elementos principales de la interfaz.
const form = document.getElementById("contactForm");
const listContainer = document.getElementById("contactList");
const formTitle = document.getElementById("formTitle");
const saveBtn = document.getElementById("saveBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const themeToggle = document.getElementById("themeToggle");
const contactIdInput = document.getElementById("contactId");
const contactCounter = document.getElementById("contactCounter");
const telefonoInput = document.getElementById("telefono");
const dpiInput = document.getElementById("dpi");
const fechaNacimientoInput = document.getElementById("fechaNacimiento");

// Estado principal en memoria de la agenda.
let contacts = loadContacts();
let editingId = null;

// Validación inicial para evitar errores si cambia el HTML por accidente.
const requiredElements = [
  form,
  listContainer,
  formTitle,
  saveBtn,
  cancelEditBtn,
  themeToggle,
  contactIdInput,
  contactCounter,
  telefonoInput,
  dpiInput,
  fechaNacimientoInput
];

if (requiredElements.some((element) => !element)) {
  console.error("No se pudieron cargar todos los elementos necesarios de la interfaz.");
} else {
  configureInputRules();
  initializeTheme();
  renderContacts();

  form.addEventListener("submit", handleSubmit);
  cancelEditBtn.addEventListener("click", resetForm);
  themeToggle.addEventListener("click", toggleTheme);
}

/**
 * Obtiene la fecha local de hoy en formato YYYY-MM-DD para usar en inputs date.
 */
function getTodayIsoDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Configura restricciones para evitar errores de captura:
 * - Fecha de nacimiento no puede ser posterior a hoy.
 * - Teléfono y DPI solo aceptan dígitos (teclado y pegado).
 */
function configureInputRules() {
  fechaNacimientoInput.max = getTodayIsoDate();
  enforceNumericInput(telefonoInput, 8);
  enforceNumericInput(dpiInput, 13);
}

/**
 * Fuerza un campo a solo números y respeta longitud máxima.
 * Se bloquean teclas no numéricas y también se limpia texto pegado.
 */
function enforceNumericInput(input, maxLength) {
  const allowedKeys = new Set([
    "Backspace",
    "Delete",
    "Tab",
    "ArrowLeft",
    "ArrowRight",
    "Home",
    "End"
  ]);

  input.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (allowedKeys.has(event.key)) return;
    if (!/^\d$/.test(event.key)) {
      event.preventDefault();
    }
  });

  input.addEventListener("input", () => {
    input.value = input.value.replace(/\D/g, "").slice(0, maxLength);
  });
}

/**
 * Carga los contactos almacenados y retorna una lista segura.
 */
function loadContacts() {
  const raw = localStorage.getItem(STORAGE_KEY_CONTACTS);
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Guarda el estado actual de contactos en localStorage.
 */
function persistContacts() {
  localStorage.setItem(STORAGE_KEY_CONTACTS, JSON.stringify(contacts));
}

/**
 * Genera un id único con respaldo para navegadores sin crypto.randomUUID.
 */
function generateId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `id_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Toma los valores del formulario y construye el objeto contacto.
 * Se fuerzan reglas para que todos los contactos sean de Guatemala.
 */
function readFormData() {
  return {
    id: editingId ?? generateId(),
    nombres: form.nombres.value.trim(),
    apellidos: form.apellidos.value.trim(),
    telefono: form.telefono.value.trim(),
    correo: form.correo.value.trim().toLowerCase(),
    direccion: form.direccion.value.trim(),
    municipio: form.municipio.value.trim(),
    departamento: form.departamento.value,
    dpi: form.dpi.value.trim(),
    fechaNacimiento: form.fechaNacimiento.value,
    categoria: form.categoria.value,
    pais: "Guatemala"
  };
}

/**
 * Valida reglas de negocio que van más allá de HTML5.
 * Se verifica que teléfono y DPI tengan formato correcto.
 */
function validateContactData(contact) {
  const phoneOk = /^\d{8}$/.test(contact.telefono);
  if (!phoneOk) {
    showAlert("warning", "Teléfono inválido", "El teléfono debe contener exactamente 8 dígitos.");
    return false;
  }

  const dpiOk = /^\d{13}$/.test(contact.dpi);
  if (!dpiOk) {
    showAlert("warning", "DPI inválido", "El DPI debe contener exactamente 13 dígitos.");
    return false;
  }

  // Regla solicitada: no se permite fecha de nacimiento posterior al día actual.
  const today = getTodayIsoDate();
  if (contact.fechaNacimiento > today) {
    showAlert("warning", "Fecha inválida", "La fecha de nacimiento no puede ser posterior al día actual.");
    return false;
  }

  return true;
}

/**
 * Evita duplicados exactos por correo para mantener consistencia.
 */
function isDuplicateEmail(contact) {
  return contacts.some((item) => item.correo === contact.correo && item.id !== contact.id);
}

/**
 * Muestra alertas con SweetAlert2.
 * Si la librería no carga, se usa alert() como respaldo.
 */
function showAlert(icon, title, text) {
  if (typeof Swal !== "undefined") {
    Swal.fire({
      icon,
      title,
      text,
      confirmButtonText: "Aceptar"
    });
    return;
  }

  alert(`${title}\n${text}`);
}

/**
 * Muestra un mensaje tipo toast para acciones cortas.
 */
function showToast(icon, title) {
  if (typeof Swal !== "undefined") {
    Swal.fire({
      toast: true,
      position: "top-end",
      icon,
      title,
      showConfirmButton: false,
      timer: 1700,
      timerProgressBar: true
    });
    return;
  }

  // Respaldo sin interrumpir demasiado.
  console.info(title);
}

/**
 * Maneja alta y edición según si existe o no un id en edición.
 */
function handleSubmit(event) {
  event.preventDefault();

  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }

  const contact = readFormData();
  if (!validateContactData(contact)) return;

  if (isDuplicateEmail(contact)) {
    showAlert("error", "Correo duplicado", "Ya existe un contacto con ese correo electrónico.");
    return;
  }

  if (editingId) {
    contacts = contacts.map((item) => (item.id === editingId ? contact : item));
    showToast("success", "Contacto actualizado correctamente");
  } else {
    contacts.push(contact);
    showToast("success", "Contacto registrado correctamente");
  }

  persistContacts();
  renderContacts();
  resetForm();
}

/**
 * Inserta los contactos en pantalla y agrega botones de acción.
 */
function renderContacts() {
  updateContactCounter();

  if (contacts.length === 0) {
    listContainer.innerHTML = '<div class="empty">No hay contactos registrados.</div>';
    return;
  }

  const cards = contacts
    .map(
      (contact) => `
        <article class="contact-card">
          <div class="contact-card__header">
            <div>
              <strong class="contact-card__title">${escapeHtml(contact.nombres)} ${escapeHtml(contact.apellidos)}</strong>
              <div class="contact-card__meta">
                <span>${escapeHtml(contact.correo)}</span>
                <span>${escapeHtml(contact.telefono)} · ${escapeHtml(contact.pais)}</span>
              </div>
            </div>
            <div class="card-actions">
              <button type="button" class="btn btn--secondary" data-action="edit" data-id="${contact.id}">Editar</button>
              <button type="button" class="btn btn--danger" data-action="delete" data-id="${contact.id}">Eliminar</button>
            </div>
          </div>

          <div class="contact-card__grid">
            <span><strong>Dirección:</strong> ${escapeHtml(contact.direccion)}</span>
            <span><strong>Municipio:</strong> ${escapeHtml(contact.municipio)}</span>
            <span><strong>Departamento:</strong> ${escapeHtml(contact.departamento)}</span>
            <span><strong>DPI:</strong> ${escapeHtml(contact.dpi)}</span>
            <span><strong>Nacimiento:</strong> ${escapeHtml(contact.fechaNacimiento)}</span>
            <span><strong>Categoría:</strong> ${escapeHtml(contact.categoria)}</span>
          </div>
        </article>
      `
    )
    .join("");

  listContainer.innerHTML = cards;

  listContainer.querySelectorAll("button[data-action='edit']").forEach((button) => {
    button.addEventListener("click", () => startEdit(button.dataset.id));
  });

  listContainer.querySelectorAll("button[data-action='delete']").forEach((button) => {
    button.addEventListener("click", () => deleteContact(button.dataset.id));
  });
}

/**
 * Mantiene visible la cantidad actual de contactos.
 */
function updateContactCounter() {
  const total = contacts.length;
  const suffix = total === 1 ? "contacto" : "contactos";
  contactCounter.textContent = `${total} ${suffix}`;
}

/**
 * Carga un contacto al formulario para permitir modificación.
 */
function startEdit(id) {
  const contact = contacts.find((item) => item.id === id);
  if (!contact) return;

  editingId = id;
  contactIdInput.value = id;

  form.nombres.value = contact.nombres;
  form.apellidos.value = contact.apellidos;
  form.telefono.value = contact.telefono;
  form.correo.value = contact.correo;
  form.direccion.value = contact.direccion;
  form.municipio.value = contact.municipio;
  form.departamento.value = contact.departamento;
  form.dpi.value = contact.dpi;
  form.fechaNacimiento.value = contact.fechaNacimiento;
  form.categoria.value = contact.categoria;

  formTitle.textContent = "Modificar contacto";
  saveBtn.textContent = "Actualizar contacto";
  cancelEditBtn.hidden = false;
  showToast("info", "Editando contacto");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/**
 * Elimina el contacto seleccionado tras confirmación.
 */
async function deleteContact(id) {
  const toDelete = contacts.find((item) => item.id === id);
  if (!toDelete) return;

  let confirmed = false;

  if (typeof Swal !== "undefined") {
    const result = await Swal.fire({
      icon: "warning",
      title: "¿Eliminar contacto?",
      text: `Se eliminará a ${toDelete.nombres} ${toDelete.apellidos}. Esta acción no se puede deshacer.`,
      showCancelButton: true,
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#b42318"
    });
    confirmed = result.isConfirmed;
  } else {
    confirmed = confirm(`¿Eliminar a ${toDelete.nombres} ${toDelete.apellidos}?`);
  }

  if (!confirmed) return;

  contacts = contacts.filter((item) => item.id !== id);
  persistContacts();
  renderContacts();
  showToast("success", "Contacto eliminado");

  if (editingId === id) {
    resetForm();
  }
}

/**
 * Limpia el formulario y vuelve al modo de registro.
 */
function resetForm() {
  editingId = null;
  contactIdInput.value = "";
  form.reset();
  formTitle.textContent = "Registrar contacto";
  saveBtn.textContent = "Guardar contacto";
  cancelEditBtn.hidden = true;
}

/**
 * Activa el tema guardado previamente o usa claro por defecto.
 */
function initializeTheme() {
  const storedTheme = localStorage.getItem(STORAGE_KEY_THEME) || "light";
  document.documentElement.setAttribute("data-theme", storedTheme);
  updateThemeButtonText(storedTheme);
}

/**
 * Cambia entre modo claro y oscuro y persiste la preferencia.
 */
function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme") || "light";
  const next = current === "light" ? "dark" : "light";

  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem(STORAGE_KEY_THEME, next);
  updateThemeButtonText(next);
  showToast("success", next === "dark" ? "Modo oscuro activado" : "Modo claro activado");
}

/**
 * Actualiza el texto del botón para indicar el siguiente modo.
 */
function updateThemeButtonText(theme) {
  themeToggle.textContent = theme === "light" ? "Cambiar a modo oscuro" : "Cambiar a modo claro";
}

/**
 * Sanitiza texto para evitar inyección de HTML al renderizar tarjetas.
 */
function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
