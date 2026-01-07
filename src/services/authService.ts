import { createUserWithEmailAndPassword } from "firebase/auth";
import { auth } from "@/config/firebase";

/**
 * Tipos de role suportados no sistema
 */
export type UserRole = "ATLETA" | "ARENA";

/**
 * Interface para os dados de registro do usuário
 */
interface CreateUserData {
  email: string;
  senha: string;
  nome: string;
  role: UserRole;
}

/**
 * Interface para o retorno da criação do usuário
 */
interface CreateUserResult {
  uid: string;
  postgresUuid: string;
  email: string;
}

/**
 * Serviço de autenticação centralizado
 * Gerencia a criação de usuários no Firebase e sincronização com Cloud Function
 */
export class AuthService {
  private static readonly CLOUD_FUNCTION_URL = 
    "https://us-central1-arenahub-auth.cloudfunctions.net/createUserProfile";

  /**
   * Cria um usuário no Firebase Authentication e sincroniza com a Cloud Function
   * 
   * @param data - Dados do usuário (email, senha, nome, role)
   * @returns Objeto contendo uid do Firebase e UUID do Postgres
   * @throws Error se a criação falhar em qualquer etapa
   */
  static async createUserWithProfile(data: CreateUserData): Promise<CreateUserResult> {
    try {
      // Criar usuário no Firebase Authentication
      const userCredential = await createUserWithEmailAndPassword(
        auth, 
        data.email, 
        data.senha
      );
      const user = userCredential.user;

      // Chamar Cloud Function para gerar Perfil e UUID (Custom Claim)
      const cloudFunctionResponse = await fetch(this.CLOUD_FUNCTION_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uid: user.uid,
          email: user.email,
          displayName: data.nome,
          role: data.role
        })
      });

      if (!cloudFunctionResponse.ok) {
        const errorText = await cloudFunctionResponse.text();
        throw new Error(
          `Erro ao criar perfil de autenticação: ${errorText || cloudFunctionResponse.statusText}`
        );
      }

      const cloudData = await cloudFunctionResponse.json();
      
      if (!cloudData.userId) {
        throw new Error("Cloud Function não retornou um userId válido");
      }

      if(!user.email) {
        throw new Error("Usuário criado sem e-mail válido");
      }

      return {
        uid: user.uid,
        postgresUuid: cloudData.userId,
        email: user.email
      };

    } catch (error: any) {
      if (error.code === "auth/email-already-in-use") {
        throw new Error("Este e-mail já está em uso. Tente fazer login ou recuperar sua senha.");
      }
      
      if (error.code === "auth/weak-password") {
        throw new Error("A senha é muito fraca. Use pelo menos 6 caracteres.");
      }
      
      if (error.code === "auth/invalid-email") {
        throw new Error("E-mail inválido. Verifique o formato do e-mail.");
      }

      throw error;
    }
  }

  /**
   * Valida se duas senhas são iguais
   * 
   * @param senha - Senha principal
   * @param confirmPassword - Confirmação da senha
   * @returns true se as senhas coincidem
   */
  static validatePasswordMatch(senha: string, confirmPassword: string): boolean {
    return senha === confirmPassword;
  }
}