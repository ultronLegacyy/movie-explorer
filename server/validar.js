// Validaciones de lo que llega del navegador. Cada una devuelve el mensaje de error, o null si todo está bien.

const esTexto = (valor) => typeof valor === 'string'

export function validarCorreo(email) {
  if (!esTexto(email) || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return 'Escribe un correo válido.'
  }
  return null
}

export function validarPassword(password) {
  // El tope evita que alguien mande textos enormes para que el hash tarde mucho
  if (!esTexto(password) || password.length < 8 || password.length > 72) {
    return 'La contraseña debe tener entre 8 y 72 caracteres.'
  }
  return null
}

export function validarNombre(nombre) {
  if (!esTexto(nombre) || nombre.trim().length < 1 || nombre.trim().length > 80) {
    return 'El nombre debe tener entre 1 y 80 caracteres.'
  }
  return null
}
