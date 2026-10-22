// =============================================================================
// repositories/subject.repository.ts — Capa de Acceso a Datos (Materias)
// =============================================================================
// ¿QUÉ ES EL PATRÓN REPOSITORIO?
// El repositorio es el único encargado de guardar, buscar, modificar y borrar datos.
// El resto de la app (servicios y controladores) no sabe ni le importa DÓNDE
// están los datos (si en memoria RAM, en un archivo JSON o en PostgreSQL).
//
// Definimos primero una INTERFAZ (`ISubjectRepository`): es un contrato.
// Hoy implementamos `InMemorySubjectRepository`. Cuando lleguemos al hito de
// PostgreSQL, crearemos `PostgresSubjectRepository` cumpliendo esta misma interfaz
// y nada en la lógica del negocio tendrá que reescribirse.
// -----------------------------------------------------------------------------

import type { Subject } from '../types/index.js'

export interface ISubjectRepository {
  findAll(): Promise<Subject[]>
  findById(id: string): Promise<Subject | null>
}

export class InMemorySubjectRepository implements ISubjectRepository {
  // Datos semilla (iniciales) en memoria RAM
  private subjects: Subject[] = [
    { id: 'web', name: 'Desarrollo Web', color: 'bg-blue-100 text-blue-800' },
    { id: 'bd', name: 'Bases de Datos', color: 'bg-emerald-100 text-emerald-800' },
    { id: 'ing', name: 'Ingeniería de Software', color: 'bg-purple-100 text-purple-800' },
  ]

  // Usamos métodos asíncronos (`async / Promise`) aunque sea en memoria
  // para que la interfaz sea 100% compatible con bases de datos reales.
  async findAll(): Promise<Subject[]> {
    // Devolvemos una copia superficial para evitar mutaciones externas accidentales
    return [...this.subjects]
  }

  async findById(id: string): Promise<Subject | null> {
    const subject = this.subjects.find((s) => s.id === id)
    return subject ? { ...subject } : null
  }
}
