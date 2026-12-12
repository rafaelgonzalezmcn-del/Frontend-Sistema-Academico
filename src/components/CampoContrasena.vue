<script setup>
/**
 * Campo de contraseña con botón para mostrarla u ocultarla.
 * Antes estaba repetido tres veces en Profile.vue (hallazgo AR-3).
 */
import { ref } from 'vue';

const valor = defineModel({ type: String, default: '' });

defineProps({
  label: { type: String, required: true },
  placeholder: { type: String, default: '' }
});

const visible = ref(false);
</script>

<template>
  <div class="form-group">
    <label>{{ label }}</label>
    <div class="password-input-wrapper">
      <input v-model="valor" :type="visible ? 'text' : 'password'" :placeholder="placeholder" />
      <button
        type="button"
        class="toggle-password"
        :aria-label="visible ? 'Ocultar contraseña' : 'Mostrar contraseña'"
        @click="visible = !visible"
      >
        {{ visible ? '🙈' : '👁️' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
/* Mismos estilos de campo que en el perfil */
.form-group{
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-group label{
  font-size: 14px;
  font-weight: 500;
  color: var(--gris-700);
}

.form-group input{
  padding: 10px 12px;
  border: 1px solid var(--gris-300);
  border-radius: 8px;
  font-size: 14px;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.form-group input:focus{
  outline: none;
  border-color: #42b883;
  box-shadow: 0 0 0 3px rgba(66, 184, 131, 0.1);
}

.form-group input:disabled{
  background: var(--gris-50);
  color: var(--gris-500);
}

/* ==================== PASSWORD ==================== */
.password-input-wrapper{
  position: relative;
  display: flex;
  align-items: center;
}

.password-input-wrapper input{
  padding-right: 45px;
}

.toggle-password{
  position: absolute;
  right: 12px;
  background: none;
  border: none;
  cursor: pointer;
  font-size: 16px;
  padding: 0;
  display: flex;
  color: #666;
}

.toggle-password:hover{
  color: #333;
}
</style>
