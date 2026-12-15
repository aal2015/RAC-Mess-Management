import { useRouter } from "expo-router";
import { createUser } from "../../../api/admin";
import { useAuth } from "../../../auth/AuthContext";
import UserForm, {
    UserFormValues,
} from "../../../components/users/UserForm";

export default function AddUserScreen() {
    const router = useRouter();
    const { accessToken } = useAuth();

    async function handleSubmit(values: UserFormValues) {
        if (!accessToken) {
            throw new Error("You are not authenticated.");
        }

        await createUser(accessToken, {
            username: values.username,
            password: values.password,
            name: values.name,
            phone: values.phone,
            role: values.role,
            bus: values.role === "driver" ? values.bus : null,
        });

        router.push("./");
    }

    return (
        <UserForm
            mode="create"
            onSubmit={handleSubmit}
            onCancel={() => router.push("./")}
        />
    );
}
