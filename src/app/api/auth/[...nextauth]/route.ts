import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import axios from "axios";

type StatusAssinatura = 'ATIVA' | 'INATIVA' | 'CANCELADA' | 'ATRASADA';

declare module "next-auth" {
  interface User {
    accessToken: string;
    userId: string;
    name: string;
    role: string;
    expiresIn: number;
    imageUrl: string;
    statusAssinatura?: StatusAssinatura;
    cpfCnpj?: string;
  }

  interface Session {
    user: User;
  }
}

const handler = NextAuth({
  providers: [
    CredentialsProvider({
      name: "Firebase Credentials",
      credentials: {
        idToken: { label: "Token", type: "text" },
      },
      async authorize(credentials) {
        if (!credentials?.idToken) return null;

        const apiUrl = `${process.env.NEXT_PUBLIC_API_URL}/usuarios/me`;

        try {
          const res = await axios.get(apiUrl, {
            headers: {
              Authorization: `Bearer ${credentials.idToken}`,
            },
          });

          const userData = res.data;

          if (userData) {
            return {
              ...userData,
              id: userData.userId, 
              accessToken: credentials.idToken,
              expiresIn: userData.expiresIn || 3600, 
            };
          }
          return null;
        } catch (error: any) {
          const errorMessage = error.response?.data?.message ?? error.message ?? "Erro na validação do perfil.";
          throw new Error(errorMessage);
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.accessToken = user.accessToken;
        token.userId = user.userId;
        token.name = user.name;
        token.role = user.role;
        token.picture = user.imageUrl;
        token.statusAssinatura = user.statusAssinatura;
        token.cpfCnpj = user.cpfCnpj;

        const nowInSeconds = Math.floor(Date.now() / 1000);
        token.exp = nowInSeconds + user.expiresIn;

        return token;
      }

      if (Date.now() / 1000 > (token.exp as number)) {
        return {};
      }

      if (trigger === "update" && session) {
        token.name = session.name ?? token.name;
        token.picture = session.picture ?? token.picture;
        token.statusAssinatura = session.statusAssinatura ?? token.statusAssinatura;
        token.cpfCnpj = session.cpfCnpj ?? token.cpfCnpj;
        return token;
      }

      return token;
    },
    async session({ session, token }) {
      if (token?.userId) {
        session.user.accessToken = token.accessToken as string;
        session.user.userId = token.userId as string;
        session.user.name = token.name as string;
        session.user.role = token.role as string;
        session.user.expiresIn = token.exp as number;
        session.user.imageUrl = token.picture as string;
        session.user.statusAssinatura = token.statusAssinatura as StatusAssinatura;
        session.user.cpfCnpj = token.cpfCnpj as string | undefined;
      }

      return session;
    },
  },
  pages: {
    signIn: "/login",
    signOut: "/login",
    error: "/login",
  },
});

export { handler as GET, handler as POST };