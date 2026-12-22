import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';
import base from '../../eslint.base.mjs';

const configuracion = [...base, ...nextCoreWebVitals, ...nextTypescript];

export default configuracion;
