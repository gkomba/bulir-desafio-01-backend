export const ACCESS_COOKIE_NAME = 'access_token';
export const REFRESH_COOKIE_NAME = 'refresh_token';

// Clientes que não são navegadores (a app móvel) não guardam cookies http-only: pedem os
// tokens no corpo da resposta com este cabeçalho e enviam-nos de volta em Authorization.
export const CLIENT_TYPE_HEADER = 'x-client-type';
export const MOBILE_CLIENT = 'mobile';

// O cookie de refresh só é enviado às rotas de autenticação.
export const REFRESH_COOKIE_PATH = '/v1/auth';
