
import { useCallback, useEffect, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Modal,
    Platform,
    Pressable,
    SafeAreaView,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import ScreenHeader from "@/components/ScreenHeader";

const API_URL = process.env.EXPO_PUBLIC_API_URL;

type MealType = "lunch" | "dinner";

interface MealMenu {
    id: string;
    battalion: string;
    served_date: string;
    meal_type: MealType;
    items: string[];
}

const formatDate = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
};

const displayDate = (date: Date) =>
    date.toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
    });

export default function MealManagementScreen() {
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [showDatePicker, setShowDatePicker] = useState(false);

    const [menus, setMenus] = useState<MealMenu[]>([]);
    const [loading, setLoading] = useState(false);

    const [modalVisible, setModalVisible] = useState(false);
    const [selectedMeal, setSelectedMeal] = useState<MealType>("lunch");
    const [editingMenu, setEditingMenu] = useState<MealMenu | null>(null);

    const [items, setItems] = useState<string[]>([]);
    const [newItem, setNewItem] = useState("");
    const [saving, setSaving] = useState(false);

    const selectedDateString = formatDate(selectedDate);

    // Retrieve the token using the same storage key as your login flow.
    const getAuthHeaders = async () => {
        const token = await AsyncStorage.getItem("access_token");

        return {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        };
    };

    const fetchMenus = useCallback(async () => {
        try {
            setLoading(true);

            const headers = await getAuthHeaders();

            const response = await fetch(
                `${API_URL}/meal-items?served_date=${selectedDateString}`,
                { headers }
            );

            if (!response.ok) {
                throw new Error("Failed to fetch meal menus");
            }

            const data: MealMenu[] = await response.json();
            setMenus(data);
        } catch (error) {
            console.error(error);
            Alert.alert("Error", "Unable to load meal menus.");
        } finally {
            setLoading(false);
        }
    }, [selectedDateString]);

    useEffect(() => {
        fetchMenus();
    }, [fetchMenus]);

    const getMenu = (mealType: MealType) =>
        menus.find((menu) => menu.meal_type === mealType) ?? null;

    const changeDate = (days: number) => {
        const nextDate = new Date(selectedDate);
        nextDate.setDate(nextDate.getDate() + days);
        setSelectedDate(nextDate);
    };

    const openEditor = (mealType: MealType) => {
        const existingMenu = getMenu(mealType);

        setSelectedMeal(mealType);
        setEditingMenu(existingMenu);
        setItems(existingMenu ? [...existingMenu.items] : []);
        setNewItem("");
        setModalVisible(true);
    };

    const addItem = () => {
        const trimmedItem = newItem.trim();

        if (!trimmedItem) return;

        if (
            items.some(
                (item) => item.toLowerCase() === trimmedItem.toLowerCase()
            )
        ) {
            Alert.alert("Duplicate item", "This food item already exists.");
            return;
        }

        setItems((previous) => [...previous, trimmedItem]);
        setNewItem("");
    };

    const removeItem = (index: number) => {
        setItems((previous) => previous.filter((_, i) => i !== index));
    };

    const saveMenu = async () => {
        if (items.length === 0) {
            Alert.alert("Empty menu", "Please add at least one food item.");
            return;
        }

        try {
            setSaving(true);

            const headers = await getAuthHeaders();

            const payload = {
                served_date: selectedDateString,
                meal_type: selectedMeal,
                items,
            };

            const url = editingMenu
                ? `${API_URL}/meal-items/${editingMenu.id}`
                : `${API_URL}/meal-items`;

            const response = await fetch(url, {
                method: editingMenu ? "PATCH" : "POST",
                headers,
                body: JSON.stringify(payload),
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => null);
                throw new Error(
                    errorData?.detail || "Unable to save meal menu"
                );
            }

            setModalVisible(false);
            await fetchMenus();

            Alert.alert("Success", "Meal menu saved successfully.");
        } catch (error) {
            Alert.alert(
                "Error",
                error instanceof Error ? error.message : "Something went wrong."
            );
        } finally {
            setSaving(false);
        }
    };

    const deleteMenu = (mealType: MealType) => {
        const menu = getMenu(mealType);

        if (!menu) return;

        Alert.alert(
            "Delete menu",
            `Are you sure you want to delete the ${mealType} menu?`,
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Delete",
                    style: "destructive",
                    onPress: async () => {
                        try {
                            const headers = await getAuthHeaders();

                            const response = await fetch(
                                `${API_URL}/meal-items/${menu.id}`,
                                {
                                    method: "DELETE",
                                    headers,
                                }
                            );

                            if (!response.ok) {
                                throw new Error("Unable to delete menu");
                            }

                            await fetchMenus();
                        } catch (error) {
                            Alert.alert("Error", "Unable to delete meal menu.");
                        }
                    },
                },
            ]
        );
    };

    const renderMealCard = (
        mealType: MealType,
        icon: string,
        description: string
    ) => {
        const menu = getMenu(mealType);

        return (
            <View style={styles.mealCard}>
                <View style={styles.mealHeader}>
                    <View>
                        <Text style={styles.mealIcon}>{icon}</Text>
                        <Text style={styles.mealTitle}>
                            {mealType === "lunch" ? "Lunch" : "Dinner"}
                        </Text>
                        <Text style={styles.mealDescription}>
                            {description}
                        </Text>
                    </View>

                    <View style={styles.countBadge}>
                        <Text style={styles.countText}>
                            {menu?.items.length ?? 0} items
                        </Text>
                    </View>
                </View>

                {menu && menu.items.length > 0 ? (
                    <View style={styles.itemList}>
                        {menu.items.map((item, index) => (
                            <View key={`${item}-${index}`} style={styles.foodItem}>
                                <View style={styles.bullet} />
                                <Text style={styles.foodItemText}>{item}</Text>
                            </View>
                        ))}
                    </View>
                ) : (
                    <View style={styles.emptyMenu}>
                        <Text style={styles.emptyText}>
                            No {mealType} menu added yet.
                        </Text>
                    </View>
                )}

                <View style={styles.cardActions}>
                    {menu && (
                        <Pressable
                            style={styles.deleteButton}
                            onPress={() => deleteMenu(mealType)}
                        >
                            <Text style={styles.deleteButtonText}>Delete</Text>
                        </Pressable>
                    )}

                    <Pressable
                        style={styles.editButton}
                        onPress={() => openEditor(mealType)}
                    >
                        <Text style={styles.editButtonText}>
                            {menu ? "Edit menu" : "Add menu"}
                        </Text>
                    </Pressable>
                </View>
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            <ScreenHeader
                title="Meal Management"
                subtitle={`Manage daily lunch and dinner menus`}
            />
            <ScrollView
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
            >

                {/* DATE SELECTOR */}
                <View style={styles.dateCard}>
                    <Text style={styles.sectionLabel}>SELECT DATE</Text>

                    <View style={styles.dateRow}>
                        <Pressable
                            style={styles.dateArrow}
                            onPress={() => changeDate(-1)}
                        >
                            <Text style={styles.arrowText}>‹</Text>
                        </Pressable>

                        <Pressable
                            style={styles.dateDisplay}
                            onPress={() => setShowDatePicker(true)}
                        >
                            <Text style={styles.dateText}>
                                {displayDate(selectedDate)}
                            </Text>
                            <Text style={styles.calendarText}>📅</Text>
                        </Pressable>

                        <Pressable
                            style={styles.dateArrow}
                            onPress={() => changeDate(1)}
                        >
                            <Text style={styles.arrowText}>›</Text>
                        </Pressable>
                    </View>

                    <Pressable
                        onPress={() => setSelectedDate(new Date())}
                    >
                        <Text style={styles.todayText}>Go to today</Text>
                    </Pressable>
                </View>

                {showDatePicker && (
                    <DateTimePicker
                        value={selectedDate}
                        mode="date"
                        display={Platform.OS === "ios" ? "spinner" : "default"}
                        onChange={(event, date) => {
                            setShowDatePicker(Platform.OS === "ios");

                            if (date) {
                                setSelectedDate(date);
                            }
                        }}
                    />
                )}

                <View style={styles.menuSection}>
                    <Text style={styles.sectionTitle}>Daily menu</Text>

                    {loading ? (
                        <ActivityIndicator
                            size="large"
                            style={styles.loader}
                        />
                    ) : (
                        <>
                            {renderMealCard(
                                "lunch",
                                "☀️",
                                "Afternoon meal"
                            )}

                            {renderMealCard(
                                "dinner",
                                "🌙",
                                "Evening meal"
                            )}
                        </>
                    )}
                </View>
            </ScrollView>

            {/* ADD / EDIT MENU MODAL */}
            <Modal
                visible={modalVisible}
                animationType="slide"
                transparent
                onRequestClose={() => setModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <View>
                                <Text style={styles.modalTitle}>
                                    {editingMenu ? "Edit menu" : "Add menu"}
                                </Text>
                                <Text style={styles.modalSubtitle}>
                                    {selectedMeal.toUpperCase()} · {selectedDateString}
                                </Text>
                            </View>

                            <Pressable
                                onPress={() => setModalVisible(false)}
                            >
                                <Text style={styles.closeButton}>✕</Text>
                            </Pressable>
                        </View>

                        <Text style={styles.sectionLabel}>FOOD ITEMS</Text>

                        <FlatList
                            data={items}
                            keyExtractor={(item, index) => `${item}-${index}`}
                            style={styles.modalList}
                            ListEmptyComponent={
                                <Text style={styles.emptyText}>
                                    No food items added.
                                </Text>
                            }
                            renderItem={({ item, index }) => (
                                <View style={styles.modalFoodItem}>
                                    <Text style={styles.modalFoodText}>{item}</Text>

                                    <Pressable onPress={() => removeItem(index)}>
                                        <Text style={styles.removeText}>Remove</Text>
                                    </Pressable>
                                </View>
                            )}
                        />

                        <View style={styles.inputRow}>
                            <TextInput
                                style={styles.itemInput}
                                placeholder="Enter food item"
                                placeholderTextColor="#888"
                                value={newItem}
                                onChangeText={setNewItem}
                                onSubmitEditing={addItem}
                                returnKeyType="done"
                            />

                            <Pressable
                                style={styles.addButton}
                                onPress={addItem}
                            >
                                <Text style={styles.addButtonText}>+ Add</Text>
                            </Pressable>
                        </View>

                        <Pressable
                            style={[
                                styles.saveButton,
                                saving && styles.disabledButton,
                            ]}
                            onPress={saveMenu}
                            disabled={saving}
                        >
                            {saving ? (
                                <ActivityIndicator color="#fff" />
                            ) : (
                                <Text style={styles.saveButtonText}>
                                    Save menu
                                </Text>
                            )}
                        </Pressable>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#F5F6FA",
    },
    content: {
        padding: 20,
        paddingBottom: 40,
    },
    pageHeader: {
        marginBottom: 24,
    },
    pageTitle: {
        fontSize: 25,
        fontWeight: "700",
        color: "#202431",
    },
    pageSubtitle: {
        fontSize: 14,
        color: "#777D8A",
        marginTop: 5,
    },
    dateCard: {
        backgroundColor: "#FFFFFF",
        borderRadius: 14,
        padding: 16,
        marginBottom: 25,
    },
    sectionLabel: {
        fontSize: 11,
        fontWeight: "700",
        color: "#858B98",
        letterSpacing: 1,
        marginBottom: 12,
    },
    dateRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    dateArrow: {
        width: 36,
        height: 36,
        backgroundColor: "#F1F2F6",
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
    },
    arrowText: {
        fontSize: 26,
        color: "#333A49",
    },
    dateDisplay: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 5,
    },
    dateText: {
        fontSize: 14,
        fontWeight: "600",
        color: "#252B38",
        textAlign: "center",
    },
    calendarText: {
        marginLeft: 7,
    },
    todayText: {
        color: "#3867D6",
        fontWeight: "600",
        fontSize: 13,
        textAlign: "center",
        marginTop: 15,
    },
    menuSection: {
        gap: 16,
    },
    sectionTitle: {
        fontSize: 19,
        fontWeight: "700",
        color: "#252B38",
    },
    mealCard: {
        backgroundColor: "#FFFFFF",
        borderRadius: 14,
        padding: 17,
    },
    mealHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "flex-start",
    },
    mealIcon: {
        fontSize: 23,
        marginBottom: 5,
    },
    mealTitle: {
        fontSize: 19,
        fontWeight: "700",
        color: "#252B38",
    },
    mealDescription: {
        fontSize: 13,
        color: "#858B98",
        marginTop: 3,
    },
    countBadge: {
        backgroundColor: "#EEF2FF",
        borderRadius: 20,
        paddingHorizontal: 11,
        paddingVertical: 6,
    },
    countText: {
        fontSize: 12,
        color: "#3867D6",
        fontWeight: "600",
    },
    itemList: {
        marginTop: 18,
        gap: 12,
    },
    foodItem: {
        flexDirection: "row",
        alignItems: "center",
    },
    bullet: {
        width: 7,
        height: 7,
        borderRadius: 4,
        backgroundColor: "#4774D8",
        marginRight: 12,
    },
    foodItemText: {
        fontSize: 15,
        color: "#454B58",
    },
    emptyMenu: {
        backgroundColor: "#F7F8FA",
        borderRadius: 9,
        padding: 16,
        marginTop: 17,
    },
    emptyText: {
        fontSize: 13,
        color: "#9298A4",
        textAlign: "center",
    },
    cardActions: {
        flexDirection: "row",
        justifyContent: "flex-end",
        alignItems: "center",
        gap: 16,
        marginTop: 20,
        paddingTop: 13,
        borderTopWidth: 1,
        borderTopColor: "#F0F1F4",
    },
    editButton: {
        backgroundColor: "#3867D6",
        paddingHorizontal: 17,
        paddingVertical: 10,
        borderRadius: 8,
    },
    editButtonText: {
        color: "#FFFFFF",
        fontSize: 13,
        fontWeight: "600",
    },
    deleteButton: {
        padding: 8,
    },
    deleteButtonText: {
        color: "#D64545",
        fontSize: 13,
        fontWeight: "600",
    },
    loader: {
        marginVertical: 40,
    },
    modalOverlay: {
        flex: 1,
        justifyContent: "flex-end",
        backgroundColor: "rgba(0,0,0,0.45)",
    },
    modalContent: {
        backgroundColor: "#FFFFFF",
        borderTopLeftRadius: 22,
        borderTopRightRadius: 22,
        padding: 22,
        paddingBottom: 35,
        maxHeight: "85%",
    },
    modalHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 25,
    },
    modalTitle: {
        fontSize: 21,
        fontWeight: "700",
        color: "#252B38",
    },
    modalSubtitle: {
        color: "#858B98",
        fontSize: 12,
        marginTop: 5,
    },
    closeButton: {
        fontSize: 22,
        color: "#555B68",
        padding: 5,
    },
    modalList: {
        maxHeight: 240,
        marginBottom: 15,
    },
    modalFoodItem: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingVertical: 13,
        borderBottomWidth: 1,
        borderBottomColor: "#F0F1F4",
    },
    modalFoodText: {
        fontSize: 15,
        color: "#333A49",
    },
    removeText: {
        color: "#D64545",
        fontSize: 13,
        fontWeight: "600",
    },
    inputRow: {
        flexDirection: "row",
        gap: 10,
        marginTop: 10,
    },
    itemInput: {
        flex: 1,
        backgroundColor: "#F4F5F8",
        borderRadius: 9,
        paddingHorizontal: 13,
        paddingVertical: 12,
        fontSize: 14,
        color: "#252B38",
    },
    addButton: {
        backgroundColor: "#E9EEFC",
        paddingHorizontal: 16,
        justifyContent: "center",
        borderRadius: 9,
    },
    addButtonText: {
        color: "#3867D6",
        fontWeight: "700",
    },
    saveButton: {
        backgroundColor: "#3867D6",
        padding: 15,
        borderRadius: 10,
        alignItems: "center",
        marginTop: 22,
    },
    saveButtonText: {
        color: "#FFFFFF",
        fontWeight: "700",
        fontSize: 15,
    },
    disabledButton: {
        opacity: 0.6,
    },
});
