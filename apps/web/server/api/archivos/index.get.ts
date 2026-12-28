export default endpoint('web:archivos.ver', async () => {
	const biblioteca = useBiblioteca();
	return { ...(await biblioteca.listar()), usaDrive: biblioteca.usaDrive };
});
