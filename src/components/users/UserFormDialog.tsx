import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Eye, EyeOff } from "lucide-react";
import {
  AGENCY_CITIES,
  USER_STATUSES,
  USER_POSITIONS,
  makeUserSchema,
  type UserFormValues,
  type User,
} from "@/lib/user-schema";
import { AvatarUploader } from "./AvatarUploader";
import { getClients } from "@/api/client";
import type { Client } from "@/types";
import { useToastStore } from "@/store/toast";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: User | null;
  onSubmit: (values: UserFormValues) => void;
};

export function UserFormDialog({ open, onOpenChange, initial, onSubmit }: Props) {
  const isEdit = !!initial;
  const [showPwd, setShowPwd] = useState(false);

  const form = useForm<UserFormValues>({
    resolver: zodResolver(makeUserSchema(isEdit)),
    defaultValues: {
      fullName: "",
      username: "",
      password: "",
      city: undefined as unknown as UserFormValues["city"],
      status: "actif",
      phone: "",
      email: "",
      position: undefined as unknown as UserFormValues["position"],
      client: null,
      avatarUrl: undefined,
    },
  });

  const addToast = useToastStore((s) => s.addToast);
  const [clients, setClients] = useState<Client[]>([]);
  const [loadingClients, setLoadingClients] = useState(false);
  const watchedPosition = form.watch("position");

  useEffect(() => {
    if (!open || watchedPosition !== "Client Conciergerie") return;
    let active = true;
    setLoadingClients(true);
    getClients()
      .then((res) => {
        if (!active) return;
        const raw = res.data;
        const list: Client[] = Array.isArray(raw) ? raw : raw?.results || [];
        const sorted = [...list].sort((a, b) => {
          const aAirbnb = a.type_client_airbnb || a.trigramme ? 0 : 1;
          const bAirbnb = b.type_client_airbnb || b.trigramme ? 0 : 1;
          if (aAirbnb !== bAirbnb) return aAirbnb - bAirbnb;
          const aLabel = a.display_name || a.entity_name || a.full_name || `${a.first_name} ${a.last_name}`.trim();
          const bLabel = b.display_name || b.entity_name || b.full_name || `${b.first_name} ${b.last_name}`.trim();
          return aLabel.localeCompare(bLabel);
        });
        setClients(sorted);
      })
      .catch(() => {
        if (active) addToast("Impossible de charger la liste des clients", "error");
      })
      .finally(() => {
        if (active) setLoadingClients(false);
      });
    return () => {
      active = false;
    };
  }, [open, watchedPosition, addToast]);

  useEffect(() => {
    if (open && watchedPosition && watchedPosition !== "Client Conciergerie") {
      if (form.getValues("client") != null) {
        form.setValue("client", null);
      }
    }
  }, [open, watchedPosition, form]);

  useEffect(() => {
    if (open) {
      form.reset(
        initial
          ? {
              fullName: initial.fullName,
              username: initial.username,
              password: "",
              city: initial.city,
              status: initial.status,
              phone: initial.phone,
              email: initial.email,
              position: initial.position,
              client: initial.client ?? null,
              avatarUrl: initial.avatarUrl,
            }
          : {
              fullName: "",
              username: "",
              password: "",
              city: undefined as unknown as UserFormValues["city"],
              status: "actif",
              phone: "",
              email: "",
              position: undefined as unknown as UserFormValues["position"],
              client: null,
              avatarUrl: undefined,
            },
      );
      setShowPwd(false);
    }
  }, [open, initial, form]);

  const handleSubmit = form.handleSubmit(
    (values) => {
      onSubmit(values);
    },
    (errors) => {
      const first = Object.keys(errors)[0] as keyof UserFormValues | undefined;
      if (first) form.setFocus(first);
    },
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Modifier l'utilisateur" : "Ajouter un utilisateur"}
          </DialogTitle>
          <DialogDescription>
            Renseignez les informations ci-dessous. Les champs sont obligatoires.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={handleSubmit} className="space-y-5">
            <FormField
              control={form.control}
              name="avatarUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Photo de profil</FormLabel>
                  <FormControl>
                    <AvatarUploader
                      value={field.value}
                      onChange={field.onChange}
                      name={form.watch("fullName")}
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="fullName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nom & prénom</FormLabel>
                    <FormControl>
                      <Input placeholder="Ex. Sofia El Amrani" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="username"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nom d'utilisateur</FormLabel>
                    <FormControl>
                      <Input placeholder="selamrani" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Mot de passe
                      {isEdit && (
                        <span className="ml-1 text-xs text-muted-foreground">
                          (laisser vide pour conserver)
                        </span>
                      )}
                    </FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Input
                          type={showPwd ? "text" : "password"}
                          placeholder="••••••••"
                          {...field}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPwd((v) => !v)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                          tabIndex={-1}
                        >
                          {showPwd ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input type="email" placeholder="nom@example.ma" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Numéro de téléphone</FormLabel>
                    <FormControl>
                      <Input placeholder="+212 600 00 00 00" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="position"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Type de poste</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Sélectionner un poste" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {USER_POSITIONS.map((p) => (
                          <SelectItem key={p} value={p}>
                            {p}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {watchedPosition === "Client Conciergerie" && (
                <FormField
                  control={form.control}
                  name="client"
                  render={({ field }) => (
                    <FormItem className="sm:col-span-2">
                      <FormLabel>Client / Conciergerie associé (optionnel)</FormLabel>
                      <Select
                        value={field.value ? String(field.value) : "__none__"}
                        onValueChange={(v) => field.onChange(v === "__none__" ? null : Number(v))}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue
                              placeholder={
                                loadingClients
                                  ? "Chargement des clients..."
                                  : "Associer à un client Conciergerie / Airbnb"
                              }
                            />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="__none__">Aucun client lié</SelectItem>
                          {clients.map((c) => {
                            const label =
                              c.display_name ||
                              c.entity_name ||
                              c.full_name ||
                              `${c.first_name} ${c.last_name}`.trim();
                            return (
                              <SelectItem key={c.id} value={String(c.id)}>
                                {label}
                                {c.trigramme ? ` (${c.trigramme})` : ""}
                                {c.type_client_airbnb === "conciergerie" ? " · Conciergerie" : ""}
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
              <FormField
                control={form.control}
                name="city"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Ville de l'agence</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Sélectionner une ville" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {AGENCY_CITIES.map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Statut du compte</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Statut" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {USER_STATUSES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {s === "actif" ? "Actif" : "Désactivé"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Annuler
              </Button>
              <Button type="submit">
                {isEdit ? "Enregistrer" : "Créer l'utilisateur"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
