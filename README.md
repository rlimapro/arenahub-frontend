# ArenaHub - Frontend (Next.js)

Este repositório contém a camada de interface do projeto ArenaHub. A aplicação foi desenvolvida em Next.js e utiliza uma arquitetura de autenticação desacoplada, integrando-se ao Firebase Auth como Provedor de Identidade e ao Spring Boot como Resource Server.

## 🛠 Arquitetura de Integração

A integração do frontend com os serviços de backend e autenticação baseia-se em três pilares fundamentais:

- **Firebase SDK**: Identidade e emissão de tokens.
- **NextAuth.js**: Gerenciamento de sessão e ponte entre instâncias.
- **Axios Interceptors**: Comunicação segura e injetada com o backend Java.

## 🔐 Detalhamento da Implementação

### 1. Inicialização do Provedor de Identidade (Firebase)

O arquivo `src/config/firebase.ts` é responsável por instanciar o SDK do cliente. Ele estabelece a conexão direta com o Google Firebase para permitir que o usuário realize o login.

```typescript
import { initializeApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  // ... outras configurações
};

// Singleton para evitar múltiplas inicializações em instâncias de Fast Refresh do Next.js
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

export const auth = getAuth(app);
```

### 2. O "Handshake" de Autenticação (NextAuth + Spring Boot)

Diferente de uma aplicação monolítica, o login aqui ocorre em duas etapas no arquivo `src/app/api/auth/[...nextauth]/route.ts`:

1. O frontend recebe um `idToken` do Firebase.
2. Esse token é enviado para o endpoint `/usuarios/me` do backend Spring Boot.
3. O backend valida o token com o Firebase Admin SDK e retorna os dados de perfil (como a role ATLETA/ARENA e o userId do Postgres).

```typescript
// Trecho do authorize no NextAuth
async authorize(credentials) {
  if (!credentials?.idToken) return null;

  const apiUrl = `${process.env.NEXT_PUBLIC_API_URL}/usuarios/me`;

  try {
    const res = await axios.get(apiUrl, {
      headers: {
        // O token do Firebase é passado como Bearer para o Spring Boot validar
        Authorization: `Bearer ${credentials.idToken}`,
      },
    });

    const userData = res.data;

    if (userData) {
      return {
        ...userData,
        id: userData.userId,
        accessToken: credentials.idToken, // Armazena o token para uso em chamadas futuras
      };
    }

    return null;
  } catch (error) {
    throw new Error("Erro na validação do perfil.");
  }
}
```

### 3. Comunicação Segura com Interceptors (Axios)

Para que não seja necessário anexar manualmente o token em cada chamada, por exemplo, para buscar quadras, agendar horários, etc, implementamos um interceptor em `src/app/api/commom/api_requests.ts`.

#### Injeção Automática de Token e Auto-Refresh

O grande diferencial aqui é o uso do `auth.currentUser.getIdToken()`. Como o token do Firebase expira a cada 1 hora, o SDK do Firebase verifica se o token está expirado e realiza o refresh silencioso automaticamente antes de enviar a requisição ao backend Java.

```typescript
api.interceptors.request.use(async (config) => {
  let token: string | null | undefined = null;

  // Tenta obter o token direto do SDK do Firebase (garante renovação automática)
  if (auth.currentUser) {
    token = await auth.currentUser.getIdToken();
  } else {
    // Fallback para a sessão do NextAuth caso o SDK ainda não tenha carregado o usuário
    const session = await getSession();
    token = session?.user?.accessToken;
  }

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});
```

#### Tratamento Global de Erros (401 Unauthorized)

Caso o usuário perca o acesso ou o token seja revogado, o interceptor de resposta captura o erro 401 e força um logout limpo no sistema, garantindo a segurança da aplicação.

```typescript
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      // Redireciona para o login e limpa cookies de sessão
      const callbackUrl = `${window.location.origin}/login`;
      await signOut({ callbackUrl, redirect: true });
    }
    return Promise.reject(error);
  }
);
```

## 🚀 Fluxo de Dados Resumido

1. **Login**: O usuário insere credenciais no LoginComponent → Firebase retorna idToken.
2. **Sessão**: `signIn("credentials", { idToken })` é chamado → NextAuth valida com o Backend Java → Sessão persistida em Cookie Seguro.
3. **Consumo de API**: O componente chama `getMethod("/quadras")` → Interceptor injeta o idToken atualizado → Backend autoriza via FirebaseAdminSDK → Dados retornados.
