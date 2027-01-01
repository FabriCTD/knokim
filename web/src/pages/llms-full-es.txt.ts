import type { APIRoute } from 'astro';
import { resumen } from '../resumen.ts';

export const GET: APIRoute = ({ site }) => resumen('es', site!, true);
