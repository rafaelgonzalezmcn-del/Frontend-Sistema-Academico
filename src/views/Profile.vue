<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuth } from '../composables/useAuth';
import { apiNormalized as api, api as apiRaw } from '../services/apiNormalized';
import HistorialAcademico from './student/HistorialAcademico.vue';
import CampoContrasena from '@/components/CampoContrasena.vue';
import { useSelfie } from '../composables/useSelfie';

// Router
const route = useRoute();
const router = useRouter();
const { user } = useAuth();

// ==================== ESTADO ====================
const loading = ref(true);
const error = ref('');
const success = ref('');


// Usuario que se está viendo
const viewUser = ref(null);
const viewUserSelfieUrl = ref(null);

// Formulario
const form = ref({
  first_name: '',
  last_name: '',
  email: '',
  phone: '',
  current_password: '',
  new_password: '',
  confirm_password: ''
});

// ==================== SELFIE COMPOSABLE ====================
const {
  selfieFile,
  uploadingSelfie,
  showCropperModal,
  userHasSelfie,
  selfieBlobUrl,
  showDeleteConfirm,
  cropperState,
  cropperImageSrc,
  cropperImageRef,
  cropperWrapperRef,
  checkSelfie: loadSelfie,
  handleSelfieSelect,
  prepareCropper,
  confirmCrop,
  cancelCrop,
  uploadSelfie,
  deleteSelfie
} = useSelfie({
  onSuccess: (msg) => { success.value = msg; },
  onError: (msg) => { error.value = msg; }
});

// ==================== COMPUTED ====================
const isViewOnly = computed(() => {
  const userId = route.params.id;
  if (!userId) return false;
  return parseInt(userId) !== user.value?.id;
});

const displayUser = computed(() => {
  if (isViewOnly.value && viewUser.value) {
    return viewUser.value;
  }
  return user.value;
});

const showBackButton = computed(() => true);

// Cargar selfie del usuario que se está viendo
const loadViewUserSelfie = async (userId) => {
  if (!userId) return null;
  try {
    const response = await apiRaw.get(`/users/${userId}/selfie`, { responseType: 'blob', silencioso: true });
    if (response.data && response.data.size > 0) {
      return URL.createObjectURL(response.data);
    }
  } catch (e) {
    // No tiene selfie
  }
  return null;
};

// ==================== CICLO DE VIDA ====================
onMounted(async () => {
  // Limpiar mensajes al montar
  error.value = '';
  success.value = '';

  if (isViewOnly.value) {
    // Cargar datos del usuario externo
    try {
      const response = await api.get(`/users/${route.params.id}`);
      viewUser.value = response.data;
      
      // Cargar selfie si tiene
      if (response.data.has_selfie) {
        const selfieUrl = await loadViewUserSelfie(route.params.id);
        viewUserSelfieUrl.value = selfieUrl;
      }
      
      form.value = {
        first_name: response.data.first_name || '',
        last_name: response.data.last_name || '',
        email: response.data.email || '',
        phone: response.data.phone || '',
        current_password: '',
        new_password: '',
        confirm_password: ''
      };
    } catch (e) {
      error.value = 'Usuario no encontrado';
    }
  }

  if (user.value && !isViewOnly.value) {
    // Cargar datos del propio usuario
    form.value = {
      first_name: user.value.first_name || '',
      last_name: user.value.last_name || '',
      email: user.value.email || '',
      phone: user.value.phone || '',
      current_password: '',
      new_password: '',
      confirm_password: ''
    };

    // Verificar si tiene selfie
    await loadSelfie();
  }

  loading.value = false;
});

// Auto-limpiar mensajes después de 5 segundos
watch(error, (val) => {
  if (val) setTimeout(() => { error.value = ''; }, 5000);
});

watch(success, (val) => {
  if (val) setTimeout(() => { success.value = ''; }, 5000);
});

// ==================== GUARDAR PERFIL ====================
const saveProfile = async () => {
  loading.value = true;
  error.value = '';
  success.value = '';

  try {
    const data = {
      first_name: form.value.first_name,
      last_name: form.value.last_name,
      email: form.value.email,
      phone: form.value.phone
    };

    // Solo cambiar contraseña si se proporcionan los 3 campos
    if (form.value.current_password && form.value.new_password && form.value.confirm_password) {
      if (form.value.new_password !== form.value.confirm_password) {
        error.value = 'Las contraseñas no coinciden';
        loading.value = false;
        return;
      }
      data.current_password = form.value.current_password;
      data.new_password = form.value.new_password;
      data.new_password_confirmation = form.value.confirm_password;
    }

    const response = await api.put('/profile', data);
    success.value = response.message || 'Perfil actualizado correctamente';

    // Actualizar store de auth
    if (response.data) {
      user.value = response.data;
    }

    // Limpiar campos de contraseña
    form.value.current_password = '';
    form.value.new_password = '';
    form.value.confirm_password = '';

  } catch (e) {
    error.value = e.response?.data?.message || 'Error al actualizar el perfil';
  } finally {
    loading.value = false;
  }
};

// ==================== SELFIE: CONFIRMAR CROP ====================
const onConfirmCrop = async () => {
  await confirmCrop();
  // Auto-subir después de crop
  await uploadSelfie();
};

// ==================== SELFIE: ELIMINAR ====================
const confirmDeleteSelfie = async () => {
  showDeleteConfirm.value = false;
  await deleteSelfie();
};

// ==================== UTILIDADES ====================
const handleFileChange = (event) => {
  error.value = '';
  success.value = '';
  handleSelfieSelect(event);
};

const onCropperImageLoad = () => {
  prepareCropper();
};
</script>

<template>
  <div class="profile-view">
    <!-- Header -->
    <div class="page-header">
      <div class="header-content">
        <button v-if="showBackButton" @click="router.back()" class="btn-back">
          ← Volver
        </button>
        <h2>{{ isViewOnly ? 'Perfil de Usuario' : 'Mi Perfil' }}</h2>
      </div>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="loading">Cargando...</div>

    <!-- Contenido Principal -->
    <div v-else class="profile-container">
      <div class="profile-card">
        <!-- Header con Avatar -->
        <div class="profile-header">
          <div class="avatar-container">
            <!-- Selfie cargada del propio usuario -->
            <img 
              v-if="userHasSelfie && !isViewOnly" 
              :src="selfieBlobUrl" 
              alt="Tu selfie" 
              class="avatar-img"
              @error="userHasSelfie = false"
            />
            <!-- Selfie del usuario que se está viendo -->
            <img 
              v-else-if="isViewOnly && viewUserSelfieUrl" 
              :src="viewUserSelfieUrl" 
              alt="Foto de perfil" 
              class="avatar-img"
            />
            <!-- Avatar por defecto -->
            <div v-else class="avatar">
              {{ displayUser?.first_name?.charAt(0) }}{{ displayUser?.last_name?.charAt(0) }}
            </div>
            
            <!-- Botón subir selfie -->
            <label 
              v-if="!isViewOnly && !userHasSelfie" 
              class="avatar-upload-btn" 
              for="selfie-input"
            >
              📷
            </label>
            
            <!-- Botón eliminar selfie -->
            <button 
              v-if="userHasSelfie && !isViewOnly" 
              class="avatar-delete-btn" 
              @click="showDeleteConfirm = true"
              title="Eliminar selfie"
            >
              ✕
            </button>

            <!-- Input file oculto -->
            <input 
              id="selfie-input" 
              type="file" 
              accept="image/jpeg,image/png" 
              @change="handleFileChange" 
              style="display: none"
            />
          </div>
          
          <div class="user-info">
            <h3>{{ displayUser?.first_name }} {{ displayUser?.last_name }}</h3>
            <span class="role-badge">{{ displayUser?.role?.name }}</span>
          </div>
        </div>

        <!-- Formulario -->
        <form @submit.prevent="saveProfile" class="profile-form">
          <!-- Mensajes -->
          <div v-if="error" class="message error-message">{{ error }}</div>
          <div v-if="success" class="message success-message">{{ success }}</div>
          
          <!-- Datos personales -->
          <div class="form-row">
            <div class="form-group">
              <label>Nombre *</label>
              <input v-model="form.first_name" :disabled="isViewOnly" required />
            </div>
            <div class="form-group">
              <label>Apellido</label>
              <input v-model="form.last_name" :disabled="isViewOnly" />
            </div>
          </div>
          
          <div class="form-row">
            <div class="form-group">
              <label>Email *</label>
              <input v-model="form.email" type="email" :disabled="isViewOnly" required />
            </div>
            <div class="form-group">
              <label>Teléfono</label>
              <input v-model="form.phone" :disabled="isViewOnly" />
            </div>
          </div>
          
          <!-- Cambio de contraseña (solo propio perfil) -->
          <div v-if="!isViewOnly">
            <div class="divider">
              <span>Cambiar contraseña</span>
            </div>
            
            <CampoContrasena
              v-model="form.current_password"
              label="Contraseña actual"
              placeholder="Dejar en blanco si no cambiar"
            />

            <div class="form-row">
              <CampoContrasena
                v-model="form.new_password"
                label="Nueva contraseña"
                placeholder="Mínimo 8 caracteres, con letras y números"
              />
              <CampoContrasena v-model="form.confirm_password" label="Confirmar contraseña" />
            </div>
          </div>
          
          <!-- Botón guardar -->
          <div class="form-actions" v-if="!isViewOnly">
            <button type="submit" class="btn-primary" :disabled="loading">
              <span v-if="loading">Guardando...</span>
              <span v-else>Guardar Cambios</span>
            </button>
          </div>
        </form>
      </div>

      <!-- Modal Cropper -->
      <div v-if="showCropperModal" class="modal-overlay" @click.self="cancelCrop">
        <div class="cropper-modal">
          <div class="cropper-header">
            <h3>Ajustar foto de perfil</h3>
            <button class="close-btn" @click="cancelCrop">✕</button>
          </div>
          
          <div class="cropper-body">
            <div ref="cropperWrapperRef" class="cropper-wrapper">
              <img 
                v-if="selfieFile" 
                ref="cropperImageRef"
                :src="cropperImageSrc" 
                alt="Imagen a_recortar"
                class="cropper-image"
                @load="onCropperImageLoad"
                draggable="false"
              />
              <!-- Indicador círculo -->
              <div class="cropper-circle"></div>
            </div>
            
            <div class="cropper-instructions">
              <p>🖱️ Arrastra para mover</p>
              <p>🔍 Rueda del mouse para zoom</p>
            </div>
          </div>
          
          <div class="cropper-footer">
            <button type="button" class="btn btn-secondary" @click="cancelCrop">
              Cancelar
            </button>
            <button 
              type="button" 
              class="btn btn-primary" 
              @click="onConfirmCrop"
              :disabled="uploadingSelfie"
            >
              <span v-if="uploadingSelfie">Subiendo...</span>
              <span v-else>Confirmar y subir</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Modal Confirmar Eliminación -->
      <div v-if="showDeleteConfirm" class="modal-overlay" @click.self="showDeleteConfirm = false">
        <div class="confirm-dialog">
          <h3>¿Eliminar selfie?</h3>
          <p>¿Estás seguro de que quieres eliminar tu foto de perfil?</p>
          <div class="confirm-actions">
            <button class="btn btn-secondary" @click="showDeleteConfirm = false">
              Cancelar
            </button>
            <button class="btn btn-danger" @click="confirmDeleteSelfie">
              Eliminar
            </button>
          </div>
        </div>
      </div>

      <!-- Historial Académico (solo estudiantes). Un estudiante solo ve el suyo:
           el de un compañero es privado (el backend responde 403). -->
      <div v-if="displayUser?.role?.name === 'estudiante' && (!isViewOnly || user?.role?.name !== 'estudiante')" class="history-section">
        <h3 class="section-title">Historial Académico</h3>
        <HistorialAcademico :student-id="displayUser?.id" />
      </div>
    </div>
  </div>
</template>

<style scoped src="./Profile.css"></style>
