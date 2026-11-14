-- AlterTable
ALTER TABLE "users" ALTER COLUMN "nif" DROP NOT NULL;

-- Os prestadores têm sempre NIF. Os clientes não precisam dele (podem ter NULL).
ALTER TABLE "users" ADD CONSTRAINT "users_provider_has_nif" CHECK (role <> 'PROVIDER' OR nif IS NOT NULL);
