import { configureStore } from "@reduxjs/toolkit";
import { useDispatch, useSelector } from "react-redux";
import { bmsApi } from "./api";
import { uiReducer } from "./uiSlice";

export function makeStore() {
  return configureStore({
    reducer: { [bmsApi.reducerPath]: bmsApi.reducer, ui: uiReducer },
    middleware: (getDefault) => getDefault().concat(bmsApi.middleware),
  });
}

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
