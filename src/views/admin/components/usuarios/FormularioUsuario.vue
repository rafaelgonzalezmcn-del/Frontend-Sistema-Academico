<script setup>
/**
 * Formulario para crear o editar un usuario (ventana modal).
 * Muestra u oculta campos según el rol y comprueba en tiempo real si el
 * correo o la cédula ya están en uso.
 *
 * Antes estaba dentro de Users.vue (hallazgo AR-3).
 */
import { ref, computed, watch, onUnmounted } from 'vue';
import { apiNormalized as api } from '@/services/apiNormalized';
import { useAuth } from '@/composables/useAuth';
import { classifyError, getRoleName } from '@/utils/erroresApi';

const props = defineProps({
  // null = crear; un usuario = editarlo
  usuario: { type: Object, default: null },
  roles: { type: Array, default: () => [] },
  sections: { type: Array, default: () => [] }
});

const emit = defineEmits(['cerrar', 'guardado', 'error']);

const editingUser = computed(() => props.usuario);
const roles = computed(() => props.roles);

// El admin no puede cambiar su propio rol (el backend también lo impide)
const { user: usuarioActual } = useAuth();
const editandoMiCuenta = computed(() => !!props.usuario && props.usuario.id === usuarioActual.value?.id);

const u = props.usuario;
const form = ref(u
  ? {
      first_name: u.first_name,
      last_name: u.last_name || '',
      email: u.email,
      password: '',
      identification_number: u.identification_number || '',
      phone: u.phone || '',
      role_id: u.role?.id,
      section_id: u.section?.id || '',
      activo: u.activo
    }
  : {
      first_name: '', last_name: '', email: '', password: '',
      identification_number: '', phone: '', role_id: '',
      section_id: '', activo: true
    });

// Validación de cédula y correo en tiempo real
const idCheck = ref({ checking: false, available: null, existingUser: null });
let idCheckTimeout = null;
const idCheckAbort = { current: null };
const emailCheck = ref({ checking: false, available: null, existingUser: null });
let emailCheckTimeout = null;
const emailCheckAbort = { current: null };

// Caché temporal de consultas (5 s)
const checkCache = new Map();
const CACHE_TTL = 5000;

// ─── Lógica de formulario dinámico por rol ───────────────────────

const selectedRoleName = computed(() => {
  if (!form.value.role_id) return '';
  const role = roles.value.find(r => r.id === form.value.role_id);
  return role?.name || '';
});

const showSectionField = computed(() => selectedRoleName.value === 'estudiante');
const showIdentificationField = computed(() => selectedRoleName.value === 'estudiante' || selectedRoleName.value === 'profesor');
const showPhoneField = computed(() => selectedRoleName.value === 'estudiante' || selectedRoleName.value === 'profesor');
const showLastNameField = computed(() => selectedRoleName.value !== 'admin');

const showSectionWarning = computed(() => {
  return selectedRoleName.value === 'estudiante' && !form.value.section_id && !editingUser.value;
});

const modalTitle = computed(() => {
  const prefix = editingUser.value ? 'Editar' : 'Nuevo';
  if (!selectedRoleName.value && !editingUser.value) return 'Nuevo Usuario';
  if (editingUser.value) {
    const roleName = getRoleName(selectedRoleName.value);
    return `${prefix} ${roleName}`;
  }
  switch (selectedRoleName.value) {
    case 'estudiante': return 'Nuevo Estudiante';
    case 'profesor': return 'Nuevo Profesor';
    case 'admin': return 'Nuevo Administrador';
    default: return 'Nuevo Usuario';
  }
});

// Resetear campos ocultos al cambiar de rol (solo en creación)
watch(() => form.value.role_id, (newRoleId) => {
  if (editingUser.value) return;
  const roleName = roles.value.find(r => r.id === newRoleId)?.name;
  if (roleName === 'admin') {
    form.value.section_id = '';
    form.value.identification_number = '';
    form.value.phone = '';
    form.value.last_name = '';
  } else if (roleName === 'profesor') {
    form.value.section_id = '';
  }
});

// ─── Validación de cédula y email en tiempo real ─────────────────

/**
 * Función genérica reutilizable para email y cédula.
 * Cada campo tiene su propio requestId independiente para evitar
 * que escribir en uno cancele la validación del otro.
 */
const checkAvailability = async ({ field, value, excludeUserId, stateRef, abortObj, requestIdRef }) => {
  if (!value || value.trim().length < 3) {
    stateRef.value = { checking: false, available: null, existingUser: null };
    return;
  }

  // No validar en edición si el valor no cambió
  if (editingUser.value) {
    const originalValue = field === 'email'
      ? editingUser.value.email
      : editingUser.value.identification_number;
    if (value === originalValue) {
      stateRef.value = { checking: false, available: null, existingUser: null };
      return;
    }
  }

  // Cache con TTL — incluir excludeUserId en la key para evitar falsos positivos
  const normalizedValue = field === 'email' ? value.toLowerCase().trim() : value.replace(/\D/g, '');
  const cacheKey = `${field}:${normalizedValue}:${excludeUserId || 'none'}`;
  const cached = checkCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    stateRef.value = { checking: false, ...cached.result };
    return;
  }

  // Race condition protection — requestId independiente por campo
  const requestId = ++requestIdRef.current;

  if (abortObj.current) abortObj.current.abort();
  abortObj.current = new AbortController();
  const signal = abortObj.current.signal;

  stateRef.value = { checking: true, available: null, existingUser: null };

  try {
    const params = { field, value };
    if (excludeUserId) params.exclude_user_id = excludeUserId;

    const res = await api.get('/users/check-availability', { params, signal });

    // Ignorar si otro request más reciente de ESTE campo ya se disparó
    if (requestId !== requestIdRef.current) return;

    const result = res.data.available
      ? { available: true, existingUser: null }
      : { available: false, existingUser: res.data.user };

    checkCache.set(cacheKey, { result, timestamp: Date.now() });
    stateRef.value = { checking: false, ...result };
  } catch (e) {
    if (e.name === 'CanceledError' || e.name === 'AbortError') return;
    if (requestId !== requestIdRef.current) return;
    stateRef.value = { checking: false, available: null, existingUser: null };
  }
};

// Contadores independientes por campo
const idCheckRid = { current: 0 };
const emailCheckRid = { current: 0 };

const checkIdentification = () => {
  clearTimeout(idCheckTimeout);
  idCheckTimeout = setTimeout(() => {
    checkAvailability({
      field: 'identification_number',
      value: form.value.identification_number,
      excludeUserId: editingUser.value?.id,
      stateRef: idCheck,
      abortObj: idCheckAbort,
      requestIdRef: idCheckRid,
    });
  }, 500);
};

const checkEmail = () => {
  clearTimeout(emailCheckTimeout);
  emailCheckTimeout = setTimeout(() => {
    checkAvailability({
      field: 'email',
      value: form.value.email,
      excludeUserId: editingUser.value?.id,
      stateRef: emailCheck,
      abortObj: emailCheckAbort,
      requestIdRef: emailCheckRid,
    });
  }, 500);
};

watch(() => form.value.identification_number, checkIdentification);
watch(() => form.value.email, checkEmail);

const idCheckClass = computed(() => {
  if (idCheck.value.checking) return 'checking';
  if (idCheck.value.available === true) return 'available';
  if (idCheck.value.available === false) return 'taken';
  return '';
});

const idCheckText = computed(() => {
  if (idCheck.value.checking) return 'Verificando...';
  if (idCheck.value.available === true) return 'Cédula disponible';
  if (idCheck.value.available === false && idCheck.value.existingUser) {
    const roleName = getRoleName(idCheck.value.existingUser.role);
    return `Ya existe: ${idCheck.value.existingUser.name} (${roleName})`;
  }
  return '';
});

const emailCheckClass = computed(() => {
  if (emailCheck.value.checking) return 'checking';
  if (emailCheck.value.available === true) return 'available';
  if (emailCheck.value.available === false) return 'taken';
  return '';
});

const emailCheckText = computed(() => {
  if (emailCheck.value.checking) return 'Verificando...';
  if (emailCheck.value.available === true) return 'Email disponible';
  if (emailCheck.value.available === false && emailCheck.value.existingUser) {
    const roleName = getRoleName(emailCheck.value.existingUser.role);
    return `Ya existe: ${emailCheck.value.existingUser.name} (${roleName})`;
  }
  return '';
});

const closeModal = () => emit('cerrar');

const saveUser = async () => {
  try {
    if (!form.value.role_id) {
      emit('error', { message: 'Debe seleccionar un rol para el usuario', type: 'validation' });
      return;
    }

    const data = { ...form.value };
    if (!data.role_id) data.role_id = null;
    if (!data.section_id) data.section_id = null;
    if (!data.identification_number) data.identification_number = null;
    if (editingUser.value && !data.password) delete data.password;

    if (editingUser.value) {
      await api.put(`/users/${editingUser.value.id}`, data);
    } else {
      await api.post('/users', data);
    }
    emit('guardado');
  } catch (e) {
    emit('error', classifyError(e));
  }
};

onUnmounted(() => {
  clearTimeout(idCheckTimeout);
  clearTimeout(emailCheckTimeout);
  if (idCheckAbort.current) idCheckAbort.current.abort();
  if (emailCheckAbort.current) emailCheckAbort.current.abort();
});
</script>

<template>
  <div class="modal-overlay" @click.self="closeModal">
    <div class="modal">
      <div class="modal-header">
        <h3>{{ modalTitle }}</h3>
        <button @click="closeModal" class="close-btn">&times;</button>
      </div>

      <form @submit.prevent="saveUser" class="modal-body">
        <div class="form-group">
          <label>Rol *</label>
          <select v-model="form.role_id" required :disabled="editandoMiCuenta" :title="editandoMiCuenta ? 'No puedes cambiar tu propio rol' : ''">
            <option value="">Seleccionar rol</option>
            <option v-for="role in roles" :key="role.id" :value="role.id">
              {{ getRoleName(role.name) }}
            </option>
          </select>
        </div>

        <div v-if="selectedRoleName" class="role-indicator" :class="selectedRoleName">
          {{ getRoleName(selectedRoleName) }}
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>Nombre *</label>
            <input v-model="form.first_name" required />
          </div>
          <div v-if="showLastNameField" class="form-group">
            <label>Apellido</label>
            <input v-model="form.last_name" />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>Email *</label>
            <input v-model="form.email" type="email" required />
            <div v-if="emailCheck.checking || emailCheck.available !== null" class="id-check-indicator" :class="emailCheckClass">
              <span v-if="emailCheck.checking" class="id-check-icon">⏳</span>
              <span v-else-if="emailCheck.available === true" class="id-check-icon">✅</span>
              <span v-else-if="emailCheck.available === false" class="id-check-icon">❌</span>
              <span class="id-check-text">{{ emailCheckText }}</span>
              <a v-if="emailCheck.available === false && emailCheck.existingUser" :href="`/perfil/${emailCheck.existingUser.id}`" class="id-check-link">Ver perfil</a>
            </div>
          </div>
          <div class="form-group">
            <label>Contraseña {{ editingUser ? '(opcional)' : '*' }}</label>
            <input v-model="form.password" type="password" :required="!editingUser" />
          </div>
        </div>

        <div v-if="showIdentificationField" class="form-row">
          <div class="form-group">
            <label>Cédula</label>
            <input v-model="form.identification_number" />
            <div v-if="idCheck.checking || idCheck.available !== null" class="id-check-indicator" :class="idCheckClass">
              <span v-if="idCheck.checking" class="id-check-icon">⏳</span>
              <span v-else-if="idCheck.available === true" class="id-check-icon">✅</span>
              <span v-else-if="idCheck.available === false" class="id-check-icon">❌</span>
              <span class="id-check-text">{{ idCheckText }}</span>
              <a v-if="idCheck.available === false && idCheck.existingUser" :href="`/perfil/${idCheck.existingUser.id}`" class="id-check-link">Ver perfil</a>
            </div>
          </div>
          <div v-if="showPhoneField" class="form-group">
            <label>Teléfono</label>
            <input v-model="form.phone" />
          </div>
        </div>

        <div v-if="showSectionField" class="form-group">
          <label>Sección</label>
          <select v-model="form.section_id">
            <option value="">Sin asignar</option>
            <option v-for="section in sections" :key="section.id" :value="section.id">
              {{ section.grade?.name }} — {{ section.name }} ({{ section.schoolYear?.name || '' }})
            </option>
          </select>
          <small v-if="showSectionWarning" class="form-warning">
            ⚠️ Este estudiante no tiene sección asignada. Podrá asignarla después.
          </small>
        </div>

        <div class="form-group" v-if="editingUser">
          <label class="checkbox-label">
            <input v-model="form.activo" type="checkbox" />
            Usuario activo
          </label>
        </div>

        <div class="modal-footer">
          <button type="button" @click="closeModal" class="btn-cancel">Cancelar</button>
          <button type="submit" class="btn-primary">Guardar</button>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
.role-indicator {
  display: inline-block;
  padding: 4px 12px;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 12px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.role-indicator.estudiante {
  background: var(--azul-suave);
  color: var(--azul-oscuro);
}

.role-indicator.profesor {
  background: var(--verde-suave);
  color: var(--verde-oscuro);
}

.role-indicator.admin {
  background: var(--ambar-suave);
  color: var(--ambar-oscuro);
}

.form-warning {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: #b45309;
  background: #fffbeb;
  padding: 4px 8px;
  border-radius: 4px;
  border-left: 3px solid #f59e0b;
}

/* ─── Validación de cédula en tiempo real ─────────────────── */
.id-check-indicator {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  padding: 4px 10px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 500;
  transition: all 0.2s ease;
}

.id-check-indicator.checking {
  background: var(--gris-100);
  color: var(--gris-500);
}

.id-check-indicator.available {
  background: var(--verde-claro);
  color: var(--verde-oscuro);
}

.id-check-indicator.taken {
  background: var(--rojo-claro);
  color: var(--rojo);
}

.id-check-icon {
  font-size: 14px;
}

.id-check-text {
  line-height: 1.4;
}

.id-check-link {
  margin-left: auto;
  font-size: 11px;
  font-weight: 600;
  color: var(--morado);
  text-decoration: none;
  cursor: pointer;
  transition: color 0.15s ease;
}

.id-check-link:hover {
  color: #6d28d9;
  text-decoration: underline;
}
</style>
